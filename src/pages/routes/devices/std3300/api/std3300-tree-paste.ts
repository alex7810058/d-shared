import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {parseRoutes} from '../../../api/parsers'
import {routeObjectSchema} from '../../../api/schemas'
import type {ConfigKind, JsonObject, MeasureRoute} from '../../../model/types'
import {fingerprint, unwrap} from '../../../utils/utils'
import {std3300ExpectedItems, std3300WireItems} from '../model/std3300-edit'
import {serializeStd3300Json, std3300RevisionSha256} from '../utils/std3300-revision'

export type Std3300PasteTarget = {
    kind: 'fulcrum' | 'direction'
    fulcrumNo: number
    direction?: 'Vert' | 'Horz' | 'Axial'
}
export type Std3300PasteCollision = 'append' | 'replace' | 'allow-duplicate'
type WireItem = ReturnType<typeof std3300WireItems>[number]
export interface Std3300Clipboard {
    kind: 'fulcrum' | 'direction'
    wrapper: ConfigKind
    fulcrumNo: number
    direction: 'Vert' | 'Horz' | 'Axial' | null
    items: {enabled: boolean; measurementConfig: JsonObject}[]
}
export interface Std3300PastePlan {
    base: MeasureRoute
    items: WireItem[]
    operation: JsonObject
    removedItemIds: number[]
    appendedItemCount: number
}

/** Требует явного решения для непустого назначения. */
export class Std3300PasteCollisionError extends Error {}
/** Блокирует повторную запись до сверки результата. */
export class Std3300PasteUncertainError extends Error {}

function rawBody(item: WireItem) {
    const parsed = unwrap(item.measurementConfig)
    if (!parsed) throw new Error('Формат функции не поддерживает копирование СТД-3300.')
    return parsed
}
function inScope(item: WireItem, wrapper: ConfigKind, target: Std3300PasteTarget) {
    const parsed = rawBody(item)
    return (
        parsed.kind === wrapper &&
        parsed.body.fulcrumNo === target.fulcrumNo &&
        (target.kind === 'fulcrum' || parsed.body.direction === target.direction)
    )
}

/** Создаёт независимый снимок выбранной опоры или направления, как Copy в Legacy. */
export function copyStd3300Scope(
    route: MeasureRoute,
    target: Std3300PasteTarget,
): Std3300Clipboard {
    const items = std3300WireItems(route).filter((item) => {
        const {body} = rawBody(item)
        return (
            body.fulcrumNo === target.fulcrumNo &&
            (target.kind === 'fulcrum' || body.direction === target.direction)
        )
    })
    if (!items.length) throw new Error('В выбранной группе нет функций для копирования.')
    const wrapper = rawBody(items[0]!).kind
    if (items.some((item) => rawBody(item).kind !== wrapper))
        throw new Error('В группе смешаны варианты конфигурации.')
    return {
        kind: target.kind,
        wrapper,
        fulcrumNo: target.fulcrumNo,
        direction: target.kind === 'direction' ? target.direction! : null,
        items: structuredClone(
            items.map(({enabled, measurementConfig}) => ({enabled, measurementConfig})),
        ),
    }
}

/** Готовит вставку полного буфера с контрольными суммами и политикой коллизии. */
export function planStd3300Paste(
    base: MeasureRoute,
    clipboard: Std3300Clipboard,
    target: Std3300PasteTarget,
    collisionAction?: Std3300PasteCollision,
): Std3300PastePlan {
    if (base.raw.deviceSnapshot || base.raw.deviceExtension?.kind !== 'STD3300')
        throw new Error('Вставка групп СТД-3300 для этого маршрута недоступна.')
    if (
        clipboard.kind !== target.kind ||
        !Number.isInteger(target.fulcrumNo) ||
        target.fulcrumNo < 1 ||
        target.fulcrumNo > 1000 ||
        (target.kind === 'direction' && !['Vert', 'Horz', 'Axial'].includes(target.direction ?? ''))
    )
        throw new Error('Проверьте цель вставки.')
    const existing = std3300WireItems(base)
    const wrapper = existing.length ? rawBody(existing[0]!).kind : clipboard.wrapper
    const matches = existing.filter((item) => inScope(item, wrapper, target))
    if (matches.length && !collisionAction)
        throw new Std3300PasteCollisionError('В выбранной группе уже есть функции.')
    const decision = collisionAction ?? 'append'
    const removedItemIds = decision === 'replace' ? matches.map(({id}) => id) : []
    const additions = clipboard.items.map((item, index) => ({
        ...item,
        id: -index - 1,
        sortOrder: existing.length + index,
        measurementConfig: {
            [wrapper]: {
                ...rawBody({...item, id: 0, sortOrder: 0}).body,
                fulcrumNo: target.fulcrumNo,
                ...(target.kind === 'direction' ? {direction: target.direction!} : {}),
            },
        },
    }))
    const items = [...existing.filter(({id}) => !removedItemIds.includes(id)), ...additions]
    const sorted = std3300ExpectedItems({
        base,
        command: {action: 'clear'},
        operation: {},
        items,
        removedItemIds,
        routeRemovalOnEmpty: false,
    })
    return {
        base,
        items: sorted,
        removedItemIds,
        appendedItemCount: additions.length,
        operation: {
            contractVersion: 1,
            scope: target.kind,
            expectedExistingSemanticSha256: std3300RevisionSha256(
                existing
                    .toSorted((a, b) => a.id - b.id)
                    .map(
                        (x) =>
                            `${x.id}|${x.enabled ? '1' : '0'}|${x.sortOrder}|${serializeStd3300Json(x.measurementConfig)}`,
                    )
                    .join('\n'),
            ),
            expectedClipboardSemanticSha256: std3300RevisionSha256(
                clipboard.items
                    .map(
                        (x) =>
                            `${x.enabled ? '1' : '0'}|${serializeStd3300Json(x.measurementConfig)}`,
                    )
                    .join('\n'),
            ),
            expectedClipboardItemCount: clipboard.items.length,
            clipboardItems: clipboard.items,
            sourceWrapper: clipboard.wrapper,
            sourceFulcrumNo: clipboard.fulcrumNo,
            sourceDirection: clipboard.direction,
            targetWrapper: wrapper,
            targetFulcrumNo: target.fulcrumNo,
            targetDirection: target.kind === 'direction' ? target.direction! : null,
            collisionAction: decision,
        },
    }
}

async function read(base: MeasureRoute) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.getMeasureRoutes,
            data: {uid: base.uid, ids: [base.id], routeContractVersion: 5},
        },
        (data) => {
            const rows = parseRoutes(data, base.uid)
            if (rows.length !== 1 || rows[0]!.id !== base.id)
                throw new Error('Не удалось получить выбранный маршрут.')
            return rows[0]!
        },
    )
}
function header(route: MeasureRoute) {
    return {
        id: route.id,
        uid: route.uid,
        name: route.raw.name ?? '',
        routeTypeId: route.routeTypeId,
        target: route.raw.targetDeviceTypeCode ?? null,
        extension: route.raw.deviceExtension?.config,
        snapshot: route.raw.deviceSnapshot ?? null,
    }
}

/** Записывает вставку одной транзакцией и сверяет полный состав независимым чтением. */
export const std3300TreePasteRepository = {
    async reconcile(plan: Std3300PastePlan) {
        try {
            const saved = await read(plan.base)
            const actual = std3300WireItems(saved)
            const retained = plan.items.filter(({id}) => id > 0)
            const added = actual.filter(({id}) => !retained.some((old) => old.id === id))
            if (
                fingerprint(header(saved)) !== fingerprint(header(plan.base)) ||
                added.some(({id}) => plan.base.items.some((old) => old.id === id)) ||
                added.length !== plan.appendedItemCount ||
                actual.length !== plan.items.length
            )
                throw new Error('Состав отличается от ожидаемого.')
            const expected = plan.items.map((item) =>
                item.id > 0 ? item : {...item, id: added.shift()!.id},
            )
            if (fingerprint(expected) !== fingerprint(actual))
                throw new Error('Параметры сохранённых функций отличаются от ожидаемых.')
            return saved
        } catch (error) {
            throw new Std3300PasteUncertainError(
                'Не удалось подтвердить вставку. Проверьте результат перед повторной записью.',
                {cause: error},
            )
        }
    },
    async apply(plan: Std3300PastePlan, current: () => boolean = () => true) {
        const fresh = await read(plan.base)
        if (!current()) throw new Error('Рабочая сессия завершилась.')
        if (fingerprint(fresh.raw) !== fingerprint(plan.base.raw))
            throw new Error('Сохранённая версия маршрута изменилась. Обновите его перед вставкой.')
        try {
            const extension = plan.base.raw.deviceExtension!
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.putMeasureRoute,
                    data: {
                        uid: plan.base.uid,
                        routeContractVersion: 5,
                        std3300SemanticRouteTreePaste: plan.operation,
                        measureRoute: {
                            id: plan.base.id,
                            uid: plan.base.uid,
                            name: plan.base.raw.name ?? '',
                            routeTypeId: plan.base.routeTypeId,
                            deviceExtension: {
                                kind: 'STD3300',
                                contractVersion: 1,
                                config: extension.config!,
                            },
                            items: plan.items,
                        },
                    },
                },
                (data) => parseSchema(routeObjectSchema, data),
            )
        } catch (error) {
            if (error instanceof ApiResponseError)
                throw new Error(
                    'Не удалось вставить функции. Проверьте актуальность маршрута и связи удаляемых функций с расчётными маршрутами.',
                    {cause: error},
                )
        }
        return std3300TreePasteRepository.reconcile(plan)
    },
}
