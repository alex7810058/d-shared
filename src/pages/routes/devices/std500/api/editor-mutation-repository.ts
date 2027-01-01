import {z} from 'zod'

import {measureRouteItemSchema, routeReadHeaderSchema} from '@/entities/route'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {
    EditorMutation,
    EditorMutationResult,
    Std500RouteKind,
} from '../../../model/editor-mutation'
import type {MeasureRoute} from '../../../model/types'

/** Собирает снимок черновика, сохраняя неизвестные метаданные исходного DTO. */
export function editorRouteSnapshot(route: MeasureRoute) {
    return {
        ...route.raw,
        id: route.id,
        uid: route.uid,
        name: route.name,
        routeTypeId: route.routeTypeId,
        items: route.items.map((item) => ({
            ...item.raw,
            id: item.id,
            tagAddr: item.tagAddr,
            enabled: item.enabled,
            sortOrder: item.sortOrder,
            measurementConfig: item.measurementConfig,
            ...(item.std500CopiedDisplayNameSourceId !== undefined
                ? {std500CopiedDisplayNameSourceId: item.std500CopiedDisplayNameSourceId}
                : {}),
        })),
    }
}

const itemIdSchema = z.int().refine((id) => Number.isSafeInteger(id) && id !== 0)
const itemSchema = measureRouteItemSchema
    .extend({
        id: itemIdSchema,
        std500CopiedDisplayNameSourceId: z.int().positive().max(2147483647).optional(),
    })
    .refine((item) => item.std500CopiedDisplayNameSourceId === undefined || item.id < 0)
const canonicalBodySchema = z
    .object({
        fulcrumNo: z.int().min(1).max(32767),
        direction: z.enum(['Vert', 'Horz', 'Axial']),
        mode: z.enum(['Ordinary', 'Rounded']),
        deviceType: z.literal('STD500'),
        inputKind: z.literal('Signal'),
        units: z.literal('Speed'),
        input: z.literal('PlugAndPlay'),
        upperFreq: z.literal(1000),
        size: z.literal(8192),
        avgCount: z.literal(1),
        filterFreq: z.literal(12.5),
        scale: z.null().optional(),
        unitChannelNo: z.null().optional(),
        legacyScaleField: z.literal(39),
        legacyInputField: z.literal(8),
        legacyGainField: z.literal(1),
        legacySynchField: z.literal(0),
        legacyAggregateIdentity: z.string().min(1),
        legacyDirectionField: z.number(),
    })
    .refine((body) => body.legacyDirectionField === {Vert: 1, Horz: 2, Axial: 4}[body.direction])

/** Проверяет снимок мутации, включая отсутствие записи, пустой состав и уникальность ID. */
export function parseEditorMutation(data: unknown, source: MeasureRoute): EditorMutationResult {
    const response = parseSchema(
        z
            .object({
                measureRoute: routeReadHeaderSchema.extend({
                    id: z.literal(source.id),
                    uid: z.literal(source.uid),
                    routeTypeId: z.literal(source.routeTypeId),
                    name: z.string(),
                    items: z
                        .array(itemSchema)
                        .refine(
                            (items) => new Set(items.map((item) => item.id)).size === items.length,
                        )
                        .refine((items) =>
                            items.every((item) => {
                                const config = item.measurementConfig
                                const body = canonicalBodySchema.safeParse(config.standard)
                                return (
                                    Object.keys(config).length === 1 &&
                                    body.success &&
                                    body.data.legacyAggregateIdentity.length > 0
                                )
                            }),
                        ),
                }),
                pasteSummary: z
                    .object({
                        scope: z.enum(['fulcrum', 'direction']),
                        collisionAction: z.enum(['append', 'replace', 'allow-duplicate']),
                        targetExistingItemCount: z.int().nonnegative(),
                        removedItemCount: z.int().nonnegative(),
                        appendedItemCount: z.int().nonnegative(),
                        duplicateSlotCount: z.int().nonnegative(),
                        saveBlockedByDuplicates: z.boolean(),
                    })
                    .optional(),
                warnings: z.array(z.string()),
                cleared: z.boolean(),
                routeSemanticSha256: z.string().regex(/^[a-f\d]{64}$/i),
                saveMethod: z.literal(apiMethods.std500RouteSaveRequest),
                saveRouteContractVersion: z.literal(1),
                deviceWritePerformed: z.literal(false),
            })
            .refine((value) => value.cleared === (value.measureRoute.items.length === 0)),
        data,
        'Некорректный ответ редактора СТД-500',
    )
    const raw = response.measureRoute
    return {
        route: {
            ...raw,
            items: raw.items.map(({std500CopiedDisplayNameSourceId, ...item}) => ({
                ...item,
                std500CopiedDisplayNameSourceId,
                tagAddr: item.tagAddr ?? null,
                raw: item,
            })),
            raw,
        },
        pasteSummary: response.pasteSummary,
        warnings: response.warnings,
        cleared: response.cleared,
        sha: response.routeSemanticSha256,
    }
}

export const editorMutationRepository = {
    async mutate(
        route: MeasureRoute,
        mutation: EditorMutation,
        routeKind: Std500RouteKind = 'MAIN',
    ): Promise<EditorMutationResult> {
        const measureRoute = editorRouteSnapshot(route)
        const wireMutation = {...mutation}
        // delete-item проверяет положительность ID, хотя генератор возвращает отрицательные.
        // Псевдоним существует только в этом запросе и никогда не используется для записи в БД.
        const temporaryId =
            mutation.action === 'delete-item' && Number(mutation.targetItemId) < 0
                ? mutation.targetItemId
                : undefined
        const alias = Math.max(0, ...route.items.map((item) => item.id)) + 1
        if (temporaryId !== undefined) {
            if (!Number.isSafeInteger(alias))
                throw new Error('Не удалось назначить транспортный ID')
            measureRoute.items = measureRoute.items.map((item) =>
                item.id === temporaryId ? {...item, id: alias} : item,
            )
            wireMutation.targetItemId = alias
        }
        const result = await diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.std500RouteEditorMutationRequest,
                data: {
                    measureRoute,
                    mutation: {
                        ...wireMutation,
                        routeKind,
                    },
                },
            },
            (data) => parseEditorMutation(data, route),
        )
        if (
            (mutation.action === 'paste-fulcrum' || mutation.action === 'paste-direction') &&
            !result.pasteSummary
        )
            throw new Error('Ответ вставки СТД-500 не содержит сводку R3.1')
        if (temporaryId !== undefined && result.route.items.some((item) => item.id === alias))
            throw new Error('Некорректный ответ редактора СТД-500: функция не удалена')
        return result
    },
}
