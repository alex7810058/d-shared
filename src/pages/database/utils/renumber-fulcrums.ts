import {z} from 'zod'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {restoreFulcrumNumbers} from './fulcrum-numbering'
import {itemBlock, textValue, type DraftItem} from './utils'

/** Обновляет только существующие номера меток. Координаты и подписи остаются на тех же опорах. */
export function syncFulcrumMarkers(unit: AggregateDraft) {
    const points = new Map(unit.fulcrums.map((row) => [row.id, Number(row.number)]))
    const shafts = unit.shafts.map((row) => {
        const entries = row._fulcrum_placements
        if (
            row.id !== '__fp__' ||
            !entries ||
            typeof entries !== 'object' ||
            Array.isArray(entries)
        )
            return row
        const changed: Record<string, unknown> = {...entries}
        for (const [id, value] of Object.entries(entries)) {
            const number = points.get(id)
            if (
                !value ||
                typeof value !== 'object' ||
                !('number' in value) ||
                value.number == null ||
                !number ||
                !Number.isSafeInteger(number) ||
                Number(value.number) === number
            )
                continue
            changed[id] = {...value, number}
        }
        return {...row, _fulcrum_placements: changed}
    })
    return {...unit, shafts}
}

function numbered(row: DraftItem, value: unknown) {
    const auto = row.name === 'Опора ' + textValue(row.number)
    return {
        ...row,
        number: value,
        ...(auto ? {name: 'Опора ' + textValue(value)} : {}),
    }
}

/** У отдельной опоры меняется её номер. Начало нумерации блока сдвигает все его точки на одну величину. */
export function patchFulcrumNumber(
    unit: AggregateDraft,
    id: string,
    value: unknown,
    block: boolean,
    previousFirst?: number,
) {
    if (!block)
        return syncFulcrumMarkers({
            ...unit,
            fulcrums: unit.fulcrums.map((row) => (row.id === id ? numbered(row, value) : row)),
        })
    const old = unit.blocks.find((row) => row.id === id)
    const previous = previousFirst ?? Number(old?.first_fulcrum ?? 1)
    const first = Number(value)
    const blocks = unit.blocks.map((row) => (row.id === id ? {...row, first_fulcrum: value} : row))
    if (!Number.isSafeInteger(first) || first < 1 || first > 65535) return {...unit, blocks}
    const fulcrums = unit.fulcrums.map((row) => {
        if (row.id === '__fp__' || itemBlock(unit, row) !== id || !textValue(row.number)) return row
        const number = Number(row.number) + first - previous
        return numbered(row, typeof row.number === 'string' ? String(number) : number)
    })
    return syncFulcrumMarkers({...unit, blocks, fulcrums})
}

const pointNumber = z.int().positive().max(65535)

/** Собирает фактические изменения существующих точек и независимо заданные начала блоков. */
export function fulcrumRenumber(original: AggregateDraft, draft: AggregateDraft) {
    const before = restoreFulcrumNumbers(original)
    const previous = new Map(before.fulcrums.map((row) => [row.id, row]))
    const occupied = new Set(before.fulcrums.map((row) => itemBlock(before, row)))
    const first = new Map(before.blocks.map((row) => [row.id, Number(row.first_fulcrum ?? 1)]))
    const blockStarts = draft.blocks.flatMap((row) => {
        const expectedFirst = first.get(row.id)
        const newFirst = Number(row.first_fulcrum ?? 1)
        if (expectedFirst === undefined || expectedFirst === newFirst || !occupied.has(row.id))
            return []
        if (!pointNumber.safeParse(newFirst).success)
            throw Error('Введите первый номер опоры от 1 до 65535.')
        return [{blockId: row.id, expectedFirst, newFirst}]
    })
    const changes = draft.fulcrums.flatMap((row) => {
        const old = previous.get(row.id)
        if (!old || row.id === '__fp__') return []
        const expectedOldNumber = Number(old.number),
            newNumber = Number(row.number)
        if (expectedOldNumber === newNumber || (old.number == null && row.number == null)) return []
        if (!pointNumber.safeParse(newNumber).success)
            throw Error('Введите номер опоры от 1 до 65535.')
        return [{fulcrumId: row.id, expectedOldNumber, newNumber}]
    })
    if (!changes.length && !blockStarts.length) return
    return {changes, blockStarts}
}
