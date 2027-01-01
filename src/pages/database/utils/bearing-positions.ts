import type {DraftItem} from './utils'

// Порядок строк БД не гарантирует порядок целей. Учитываем все типы подшипников опоры.
function knownPositions(linked: DraftItem[]) {
    const positions = new Set(linked.map((row) => row.rawTargetNo))
    return (
        positions.size === linked.length &&
        linked.every(
            ({rawTargetNo: n}) =>
                typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < linked.length,
        )
    )
}

/** Новая модель занимает конец списка опоры. При замене позиция принадлежит назначению. */
export function applyBearing(source: unknown[], linked: DraftItem[], item: DraftItem) {
    const previous = linked.find((row) => row.id === item.id)
    if (previous) {
        const next = Object.hasOwn(previous, 'rawTargetNo')
            ? {...item, rawTargetNo: previous.rawTargetNo}
            : item
        return source.map((row) => (row === previous ? next : row))
    }
    const only = linked[0]
    if (linked.length === 1 && only && only.rawTargetNo == null) {
        return [
            ...source.map((row) => (row === only ? {...only, rawTargetNo: 0} : row)),
            {...item, rawTargetNo: 1},
        ]
    }
    return [...source, knownPositions(linked) ? {...item, rawTargetNo: linked.length} : item]
}

/** При удалении сдвигает только следующие за удалённой позиции той же опоры. */
export function removeBearing(source: unknown[], linked: DraftItem[], item: DraftItem) {
    const remaining = source.filter((row) => row !== item)
    const position = item.rawTargetNo
    if (typeof position !== 'number' || !knownPositions(linked)) return remaining
    const changes = new Map<unknown, DraftItem>()
    for (const row of linked) {
        if (typeof row.rawTargetNo === 'number' && row.rawTargetNo > position)
            changes.set(row, {...row, rawTargetNo: row.rawTargetNo - 1})
    }
    return remaining.map((row) => changes.get(row) ?? row)
}
