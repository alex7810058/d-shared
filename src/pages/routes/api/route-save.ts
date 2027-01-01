import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {EditorCapabilities, MeasureRoute, SavedMeasureRoute} from '../model/types'
import {previewAggregateIdentity} from '../utils/standard-preview'
import {deviceTypes, fingerprint, readOnlyReason} from '../utils/utils'
import {std500EmptySaveReason, validateDraft} from '../utils/validation'
import {routeIdSchema, routeObjectSchema} from './schemas'

/** Собирает определение маршрута и при запросе Save добавляет ссылки на источники копий СТД-500. */
export function routeSaveShape(route: MeasureRoute, includeStd500CopySources = false) {
    return {
        id: route.id,
        uid: route.uid,
        name: route.name.trim(),
        routeTypeId: route.routeTypeId,
        items: route.items
            .map((item) => ({
                id: item.id,
                tagAddr: item.tagAddr,
                enabled: item.enabled,
                sortOrder: item.sortOrder,
                measurementConfig: item.measurementConfig,
                ...(includeStd500CopySources &&
                item.id < 0 &&
                item.std500CopiedDisplayNameSourceId !== undefined
                    ? {std500CopiedDisplayNameSourceId: item.std500CopiedDisplayNameSourceId}
                    : {}),
            }))
            .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    }
}

/** Сохраняет контекст для безопасного повторного чтения после неподтверждённой записи. */
export class RouteSaveUncertainError extends Error {
    readonly previousIds: number[]
    readonly expected: MeasureRoute
    readonly routeId: number | null
    constructor(previousIds: number[], expected: MeasureRoute, routeId: number | null) {
        super(
            'Сохранение не подтверждено. Изменения остались в редакторе. Перед повтором проверьте сохранённую версию маршрута.',
        )
        this.previousIds = previousIds
        this.expected = expected
        this.routeId = routeId
    }
}

/** Обозначает конфликт до записи, требующий загрузки серверного определения. */
export class RouteSaveConflictError extends Error {}

/** Записывает определение и принимает результат только после проверки карт ID и повторного чтения. */
export async function saveRoute(
    base: MeasureRoute,
    draft: MeasureRoute,
    capabilities: EditorCapabilities | undefined,
    read: (uid: number) => Promise<MeasureRoute[]>,
    isCurrentSession: () => boolean = () => true,
): Promise<SavedMeasureRoute> {
    const std500 =
        deviceTypes(base).includes('STD500') ||
        deviceTypes(draft).includes('STD500') ||
        base.editorAggregateIdentity !== undefined ||
        base.id < 0
    const reason = readOnlyReason(base) || readOnlyReason(draft)
    if (reason) throw new Error(reason)
    if (base.id !== draft.id || base.uid !== draft.uid || base.routeTypeId !== draft.routeTypeId)
        throw new Error('Контекст маршрута изменён')
    const invalid =
        std500 && !draft.items.length
            ? std500EmptySaveReason(draft, capabilities) ||
              (!draft.name.trim() ? 'Укажите название маршрута.' : '')
            : validateDraft(draft, capabilities)
    if (invalid) throw new Error(invalid)
    if (std500 && (!capabilities?.std500 || deviceTypes(draft).some((type) => type !== 'STD500')))
        throw new Error('Не удалось подтвердить сохранение СТД-500')
    const current = await read(base.uid)
    if (!isCurrentSession()) throw new Error('Рабочая сессия завершилась')
    if (base.id < 0) {
        if (current.some((row) => row.routeTypeId === base.routeTypeId))
            throw new RouteSaveConflictError(
                'Маршрут этого вида уже есть в списке. Изменения остались в редакторе. Выберите сохранённый маршрут, чтобы продолжить.',
            )
    } else {
        const existing = current.find((row) => row.id === base.id)
        if (!existing || fingerprint(existing.raw) !== fingerprint(base.raw))
            throw new RouteSaveConflictError(
                'Сохранённая версия маршрута изменилась. Проверьте свои изменения в редакторе перед загрузкой сохранённой версии.',
            )
    }
    const shape = {
        ...routeSaveShape(draft, std500),
        ...(std500 && draft.raw.targetDeviceTypeCode !== undefined
            ? {targetDeviceTypeCode: draft.raw.targetDeviceTypeCode}
            : {}),
    }
    let routeId: number | null = base.id > 0 ? base.id : null
    let expected = draft
    try {
        const result = await diezApi.request(
            {
                iface: apiIfaces.hub,
                method: std500 ? apiMethods.std500RouteSaveRequest : apiMethods.putMeasureRoute,
                data: {
                    uid: base.uid,
                    ...(!std500 ? {routeContractVersion: 5} : {}),
                    measureRoute: shape,
                },
            },
            (data) => parseSchema(routeObjectSchema, data),
        )
        if (!isCurrentSession()) throw new Error('Рабочая сессия завершилась')
        if (
            result.isSuccess === false ||
            result.measureRoutesSaved !== 1 ||
            result.measureRouteItemsSaved !== draft.items.length ||
            result.routeContractVersion !== (std500 ? 1 : 5) ||
            (std500 && (result.deviceWritePerformed !== false || result.saveIsUpload !== false))
        )
            throw new Error('Некорректный отчёт сохранения')
        if (base.id < 0)
            routeId = parseSchema(
                routeIdSchema,
                parseSchema(routeObjectSchema, result.routeIdMap)[String(base.id)],
            )
        const map = result.itemIdMap == null ? {} : parseSchema(routeObjectSchema, result.itemIdMap)
        if (base.id < 0 && current.some((row) => row.id === routeId))
            throw new Error('Получен идентификатор другого сохранённого маршрута')
        const savedItemIds: Record<number, number> = {}
        const items = draft.items.map((item) => {
            const id = item.id < 0 ? parseSchema(routeIdSchema, map[String(item.id)]) : item.id
            if (item.id < 0) savedItemIds[item.id] = id
            return {...item, id}
        })
        if (new Set(items.map((item) => item.id)).size !== items.length)
            throw new Error('Повторяющиеся ID после сохранения')
        expected = {...draft, id: routeId!, items}
        const saved = (await read(base.uid)).find((row) => row.id === routeId)
        if (
            !saved ||
            fingerprint(routeSaveShape(saved)) !== fingerprint(routeSaveShape(expected)) ||
            (std500 &&
                draft.raw.targetDeviceTypeCode === 21 &&
                saved.raw.targetDeviceTypeCode !== 21)
        )
            throw new Error('Сохранённая версия маршрута отличается от отправленной')
        return {
            ...saved,
            ...(std500 && !saved.items.length
                ? {editorAggregateIdentity: previewAggregateIdentity(draft)}
                : {}),
            savedItemIds,
        }
    } catch (error) {
        const referencedId =
            std500 && error instanceof ApiResponseError
                ? /item (\d+) is referenced by diagnosis_route_item\b/.exec(error.message)?.[1]
                : undefined
        if (referencedId)
            throw new Error(
                `Функция №${referencedId} используется в диагностическом маршруте. Изменения не сохранены. Изменения остались в редакторе.`,
                {cause: error},
            )
        throw new RouteSaveUncertainError(
            current.map((row) => row.id),
            expected,
            routeId,
        )
    }
}

/** Сверяет неизвестный результат создания, не повторяя запрос записи. */
export function reconcileNewRoute(
    rows: MeasureRoute[],
    error: RouteSaveUncertainError,
): MeasureRoute {
    const withoutIds = (route: MeasureRoute) => {
        const {id: _id, items, ...header} = routeSaveShape(route)
        return {...header, items: items.map(({id: _itemId, ...item}) => item)}
    }
    const shape =
        error.expected.id > 0 && error.expected.items.every((item) => item.id > 0)
            ? routeSaveShape
            : withoutIds
    const expected = fingerprint(shape(error.expected))
    const matches = rows.filter(
        (row) =>
            !error.previousIds.includes(row.id) &&
            (error.routeId === null || row.id === error.routeId) &&
            (error.expected.raw.targetDeviceTypeCode !== 21 ||
                row.raw.targetDeviceTypeCode === 21) &&
            fingerprint(shape(row)) === expected,
    )
    if (matches.length !== 1)
        throw new Error(
            'Не удалось однозначно найти сохранённый новый маршрут. Повторная запись остаётся заблокированной; проверьте список маршрутов.',
        )
    return matches[0]!
}
