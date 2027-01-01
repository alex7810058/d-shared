import type {EditorMutation, Std500Replacement} from '../../../model/editor-mutation'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {unwrap} from '../../../utils/utils'

/** Возвращает функции опоры из открытого маршрута, включая добавленные в черновик. */
export function std500FulcrumItems(route: MeasureRoute, fulcrumNo: number) {
    return route.items.filter(
        (item) => unwrap(item.measurementConfig)?.body.fulcrumNo === fulcrumNo,
    )
}

function slot(item: RouteItem) {
    const body = unwrap(item.measurementConfig)?.body
    return `${body?.direction}:${body?.mode}`
}

/** Добавляет созданную сервером группу к исходному составу без пересборки соседей. */
export function appendStd500GroupItems(
    source: MeasureRoute,
    mutation: EditorMutation,
    generated: MeasureRoute,
): MeasureRoute {
    const matches = (item: RouteItem) => {
        const body = unwrap(item.measurementConfig)?.body
        return (
            !!body &&
            body.fulcrumNo === mutation.targetFulcrumNo &&
            (mutation.action === 'add-fulcrum-standard' ||
                (body.direction === mutation.targetDirection &&
                    (mutation.action === 'add-direction-standard' || body.mode === mutation.mode)))
        )
    }
    if (
        !generated.items.length ||
        generated.items.some((item) => !matches(item) || item.id >= 0) ||
        source.items.some(matches) ||
        new Set(generated.items.map(slot)).size !== generated.items.length
    )
        throw new Error('Не удалось получить список добавляемых функций.')

    const ids = new Set(source.items.map((item) => item.id))
    let nextId =
        Math.min(
            0,
            ...source.items.map((item) => item.id),
            ...generated.items.map((item) => item.id),
        ) - 1
    const firstSortOrder = Math.max(-1, ...source.items.map((item) => item.sortOrder)) + 1
    const items = generated.items.map((item, index) => {
        const id = ids.has(item.id) ? nextId-- : item.id
        const sortOrder = firstSortOrder + index
        if (!Number.isSafeInteger(id) || !Number.isSafeInteger(sortOrder))
            throw new Error('Не удалось назначить ID или порядок добавляемой функции.')
        ids.add(id)
        return {...item, id, sortOrder, raw: {...item.raw, id, sortOrder}}
    })
    return {...generated, items: [...source.items, ...items]}
}

/** Принимает серверный выбор оставшихся функций, сохраняя исходные данные и порядок каждой. */
export function preserveStd500RemainingItems(
    source: MeasureRoute,
    result: MeasureRoute,
): MeasureRoute {
    const ids = new Set(result.items.map((item) => item.id))
    for (const item of result.items) {
        const original = source.items.find((previous) => previous.id === item.id)
        if (
            !original ||
            slot(original) !== slot(item) ||
            unwrap(original.measurementConfig)?.body.fulcrumNo !==
                unwrap(item.measurementConfig)?.body.fulcrumNo
        )
            throw new Error('После удаления изменился адрес оставшейся функции.')
    }
    return {...result, items: source.items.filter((item) => ids.has(item.id))}
}

/** Выбирает опору, направление или физический слот для безопасной локальной замены. */
export function std500ReplacementItems(route: MeasureRoute, target: Std500Replacement) {
    return std500FulcrumItems(route, target.targetFulcrumNo).filter((item) => {
        const body = unwrap(item.measurementConfig)?.body
        return (
            target.action === 'replace-fulcrum-standard' ||
            (body?.direction === target.targetDirection &&
                (target.action !== 'replace-function' || body.mode === target.mode))
        )
    })
}

/** Заменяет только выбранную группу серверным набором, сохраняя соседей и ID сохранённых слотов. */
export function replaceStd500GroupItems(
    draft: MeasureRoute,
    base: MeasureRoute,
    replacementTarget: Std500Replacement,
    generated: MeasureRoute,
): MeasureRoute {
    const target = std500ReplacementItems(draft, replacementTarget)
    const items = std500ReplacementItems(generated, replacementTarget)
    if (
        !target.length ||
        !items.length ||
        items.length !== generated.items.length ||
        items.some((item) => item.id >= 0) ||
        new Set(items.map(slot)).size !== items.length
    )
        throw new Error('Не удалось получить список функций для замены.')

    const targetItems = new Set(target)
    const neighbors = draft.items.filter((item) => !targetItems.has(item))
    const neighborIds = new Set(neighbors.map((item) => item.id))
    const persisted = std500ReplacementItems(base, replacementTarget).filter(
        (item) => item.id > 0 && !neighborIds.has(item.id),
    )
    const firstTempId = Math.min(0, ...draft.items.map((item) => item.id)) - 1
    const targetSortOrder = Math.min(...target.map((item) => item.sortOrder))
    // При равном sortOrder дерево сортирует по ID. После записи временные ID изменятся.
    const overlaps = neighbors.some(
        ({sortOrder}) => sortOrder >= targetSortOrder && sortOrder < targetSortOrder + items.length,
    )
    const firstSortOrder = overlaps
        ? Math.max(...neighbors.map((item) => item.sortOrder)) + 1
        : targetSortOrder
    const replacement = items.map((item, index) => {
        const id =
            persisted.find((previous) => slot(previous) === slot(item))?.id ?? firstTempId - index
        const sortOrder = firstSortOrder + index
        if (!Number.isSafeInteger(id) || !Number.isSafeInteger(sortOrder))
            throw new Error('Не удалось назначить ID или порядок функции маршрута.')
        return {...item, id, sortOrder, raw: {...item.raw, id, sortOrder}}
    })
    neighbors.splice(
        overlaps ? neighbors.length : draft.items.indexOf(target[0]!),
        0,
        ...replacement,
    )
    return {...draft, items: neighbors}
}
