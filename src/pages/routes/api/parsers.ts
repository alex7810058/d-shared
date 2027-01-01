import {z} from 'zod'

import {
    measureRouteItemSchema,
    measurementConfigSchema,
    routeReadHeaderSchema,
} from '@/entities/route'
import {apiMethods} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {
    EditorCapabilities,
    MeasureRoute,
    RouteItem,
    RouteOption,
    UnitChannel,
} from '../model/types'
import {
    editorContractSchema,
    routeItemStateSchema,
    routeListSchema,
    routeIdSchema,
    routeObjectSchema,
    routeTextSchema,
} from './schemas'

function parseItem(value: unknown, diagnostic: boolean, index: number): RouteItem {
    const raw = parseSchema(routeObjectSchema, value)
    const state = diagnostic
        ? {enabled: true, sortOrder: index}
        : parseSchema(routeItemStateSchema, raw)
    const item = diagnostic
        ? undefined
        : parseSchema(measureRouteItemSchema, raw, 'Некорректная функция маршрута')
    return {
        id: item?.id ?? parseSchema(routeIdSchema, raw.id),
        tagAddr: raw.tagAddr == null ? null : parseSchema(routeTextSchema, raw.tagAddr),
        enabled: state.enabled,
        sortOrder: state.sortOrder,
        measurementConfig:
            item?.measurementConfig ??
            parseSchema(
                measurementConfigSchema,
                raw.diagnosisConfig ?? {},
                'Некорректная конфигурация диагностической функции',
            ),
        raw,
    }
}

/** Проверяет принадлежность маршрутов агрегату, версию и уникальность ID. */
export function parseRoutes(value: unknown, uid: number, diagnostic = false): MeasureRoute[] {
    const routes = parseSchema(routeListSchema, value).map((value) => {
        const raw = parseSchema(routeObjectSchema, value)
        parseSchema(
            z.object({uid: z.literal(uid), routeContractVersion: z.literal(5)}),
            raw,
            'Маршрут относится к другому агрегату или версии контракта',
        )
        const header = parseSchema(routeReadHeaderSchema, raw)
        const items = parseSchema(routeListSchema, raw.items).map((item, index) =>
            parseItem(item, diagnostic, index),
        )
        parseSchema(
            z
                .array(z.object({id: routeIdSchema}))
                .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, {
                    error: 'Повторяющиеся идентификаторы функций',
                }),
            items,
        )
        const linked =
            diagnostic && raw.measureRoute ? parseSchema(routeObjectSchema, raw.measureRoute) : null
        return {
            id: header.id,
            uid,
            routeTypeId: diagnostic
                ? Number(linked?.routeTypeId ?? 0)
                : parseSchema(routeIdSchema, raw.routeTypeId),
            name: header.name ?? 'Маршрут №' + header.id,
            items,
            raw: header,
        }
    })
    parseSchema(
        z
            .array(z.object({id: routeIdSchema}))
            .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, {
                error: 'Повторяющиеся идентификаторы маршрутов',
            }),
        routes,
    )
    return routes
}

/** Получает варианты только из активного каталога маршрутов. */
export function parseRouteTypes(ids: ReadonlySet<number>, items: unknown): RouteOption[] {
    return parseSchema(routeListSchema, items)
        .map((value) => parseSchema(routeObjectSchema, value))
        .filter((row) => ids.has(Number(row.catalog_id)) && !row.deleted_at)
        .map((row) => ({
            id: parseSchema(routeIdSchema, row.id),
            name: parseSchema(routeTextSchema, row.name),
        }))
}

/** Читает настроенные каналы, не утверждая их аппаратную готовность. */
export function parseChannels(value: unknown, uid: number): UnitChannel[] {
    const unit = parseSchema(routeListSchema, value)
        .map((value) => parseSchema(routeObjectSchema, value))
        .find((row) => row.id === uid)
    if (!unit) throw new Error('Не удалось получить данные выбранного агрегата')
    return parseSchema(routeListSchema, unit.channels).map((value) => {
        const row = parseSchema(routeObjectSchema, value)
        return {
            no: parseSchema(routeIdSchema, row.unitChannelNo),
            name: parseSchema(routeTextSchema, row.name),
        }
    })
}

/** Проверяет возможности отдельного редактора СТД-500. */
export function parseCapabilities(value: unknown): EditorCapabilities {
    const row = parseSchema(routeObjectSchema, value)
    parseSchema(editorContractSchema, row, 'Неподдерживаемый контракт редактора СТД-500')
    const editor = parseSchema(routeObjectSchema, row.editorCapabilities)
    const directions = parseSchema(routeListSchema, editor.directions).map((value) =>
        parseSchema(routeTextSchema, value),
    )
    const modes = parseSchema(routeListSchema, editor.modes).map((value) =>
        parseSchema(routeTextSchema, value),
    )
    const parsedKinds = z
        .array(
            z.object({
                kind: z.enum(['MAIN', 'SPECIAL', 'RMS']),
                routeTypeId: z.int().positive().nullable(),
                roundedDirections: z.array(z.enum(['Vert', 'Horz', 'Axial'])).default([]),
            }),
        )
        .safeParse(editor.routeKinds)
    const routeKinds = (parsedKinds.data ?? []).flatMap((kind) =>
        kind.routeTypeId === null ? [] : [{...kind, routeTypeId: kind.routeTypeId}],
    )
    return {
        std500:
            row.routeSaveSupported === true &&
            row.serverAssignedAggregateIdentitySupported === true,
        ...(editor.workingBaseExactCopySupported === true && {workingBaseExactCopySupported: true}),
        mainRouteTypeId: routeKinds.find((kind) => kind.kind === 'MAIN')?.routeTypeId,
        routeKinds,
        mutationSupported:
            row.serverAssignedAggregateIdentitySupported === true &&
            row.routeEditorMutationSupported === true &&
            parseSchema(routeObjectSchema, row.methods).routeEditorMutation ===
                apiMethods.std500RouteEditorMutationRequest &&
            directions.length > 0 &&
            directions.every((value) => ['Vert', 'Horz', 'Axial'].includes(value)) &&
            modes.length > 0 &&
            modes.every((value) => ['Ordinary', 'Rounded'].includes(value)),
        directions,
        modes,
    }
}
