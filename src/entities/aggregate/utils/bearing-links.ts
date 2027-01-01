import type {AggregateItem} from '../model/aggregate-item'

/** Сообщает о несовместимых ссылках, не выбирая опору по порядку полей. */
export function bearingConflict(bearing: Record<string, unknown> | null) {
    if (
        bearing?.id === '__fp__' ||
        bearing?.fulcrum == null ||
        bearing.fulcrumId == null ||
        bearing.fulcrum === bearing.fulcrumId
    )
        return
    const name = typeof bearing.name === 'string' && bearing.name ? bearing.name : bearing.id
    const label = typeof name === 'string' ? ` «${name}»` : ''
    return `У подшипника${label} указаны разные опоры.`
}

/** У перенесённых из эталона подшипников ссылка на опору может храниться в fulcrumId. */
export function bearingFulcrumId(bearing: Record<string, unknown> | null) {
    if (bearingConflict(bearing) || bearing?.id === '__fp__') return ''
    const link = bearing?.fulcrum ?? bearing?.fulcrumId
    const value =
        link && typeof link === 'object'
            ? 'value' in link
                ? link.value
                : 'id' in link
                  ? link.id
                  : undefined
            : link
    return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

/** Для выноски берёт тип первого подшипника выбранной опоры в порядке конфигурации. */
export function fulcrumBearingLetter(bearings: AggregateItem[], fulcrumId: string) {
    const kind = bearings.find((bearing) => bearingFulcrumId(bearing) === fulcrumId)?.kind
    return kind === 'rolling' ? 'К' : kind === 'slide' ? 'С' : undefined
}

function normalizeBearings(rows: unknown[], mode: 'read' | 'write') {
    return rows.map((row) => {
        if (!row || typeof row !== 'object' || !('fulcrumId' in row)) return row
        const bearing = row as Record<string, unknown>
        if (bearing.id === '__fp__') return bearing
        const conflict = bearingConflict(bearing)
        if (conflict) {
            if (mode === 'read') return bearing
            throw Error(conflict)
        }
        const {fulcrumId, ...rest} = bearing
        return {...rest, fulcrum: rest.fulcrum ?? fulcrumId}
    })
}

/** Читает список в черновик, сохраняя обе ссылки при конфликте для сообщения оператору. */
export function readBearings(value: unknown) {
    if (value == null) return value
    try {
        const rows: unknown = typeof value === 'string' ? JSON.parse(value) : value
        if (!Array.isArray(rows)) throw TypeError('Ожидался список подшипников.')
        return normalizeBearings(rows, 'read')
    } catch (error) {
        throw Error('Не удалось прочитать подшипники агрегата.', {cause: error})
    }
}

/** Готовит к записи только однозначные ссылки, сохраняя остальные свойства. */
export function canonicalBearings(value: unknown): unknown {
    return Array.isArray(value) ? normalizeBearings(value, 'write') : value
}
