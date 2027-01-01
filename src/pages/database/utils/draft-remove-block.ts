import type {AggregateDraft} from '../api/aggregate-draft-api'
import {removeFulcrumAssignments} from './defect-fulcrums'
import {unlinkShafts, withoutFulcrumPlacements} from './draft-remove-item'
import {bearingFulcrumId} from './nested-elements'
import {itemBlock, referenceValue, textValue, type DraftItem} from './utils'

/** Удаляет блок и его элементы. Номера сохранённых опор и валов остаются прежними. */
export function removeBlock(
    unit: AggregateDraft,
    id: string,
    original?: AggregateDraft,
): AggregateDraft {
    const removedShafts = unit.shafts.filter(
        (row) => row.id !== '__fp__' && referenceValue(row.block) === id,
    )
    const shafts = new Set(removedShafts.map((row) => row.id))
    const points = new Set(
        unit.fulcrums
            .filter((row) => {
                const shaft = referenceValue(row.shaft)
                return shaft ? shafts.has(shaft) : referenceValue(row.block) === id
            })
            .map((row) => row.id),
    )
    const owned = (row: DraftItem) =>
        (referenceValue(row.blockId) || referenceValue(row.block)) === id
    const transmissions = new Set(unit.transmissions.filter(owned).map((row) => row.id))
    const links = unlinkShafts(
        {...unit, shafts: unit.shafts.filter((row) => !shafts.has(row.id))},
        removedShafts,
        transmissions,
    )
    const next: AggregateDraft = {
        ...unit,
        blocks: unit.blocks.filter((row) => row.id !== id),
        transmissions: links.transmissions,
        shafts: withoutFulcrumPlacements(links.shafts, points),
        fulcrums: unit.fulcrums.filter((row) => !points.has(row.id)),
        ...(Array.isArray(unit.supplements) && {
            supplements: unit.supplements.filter(
                (row) =>
                    !row ||
                    typeof row !== 'object' ||
                    (!owned(row) &&
                        !shafts.has(referenceValue(row.shaft) || referenceValue(row.shaftId)) &&
                        !points.has(referenceValue(row.fulcrum) || referenceValue(row.fulcrumId))),
            ),
        }),
        ...(Array.isArray(unit.bearings) && {
            bearings: unit.bearings.filter((row) => !points.has(bearingFulcrumId(row))),
        }),
        ...removeFulcrumAssignments(unit, points, id, true),
    }
    if (original?.blocks.some((row) => row.id === id)) {
        const block = unit.blocks.find((row) => row.id === id)
        const number = Number(block?.blockNumber ?? block?.number)
        if (Number.isSafeInteger(number) && number > 0) {
            next.blocks = next.blocks.map((row) => {
                const key = row.blockNumber != null ? 'blockNumber' : 'number'
                const current = Number(row[key])
                if (!Number.isSafeInteger(current) || current <= number) return row
                return {
                    ...row,
                    [key]: typeof row[key] === 'string' ? String(current - 1) : current - 1,
                }
            })
        }
        return next
    }
    // Для новых блоков редактор назначает сквозные номера до первой записи.
    const deletedIndex = unit.blocks.findIndex((block) => block.id === id)
    if (deletedIndex >= 0) {
        const preceding = new Set(next.blocks.slice(0, deletedIndex).map((block) => block.id))
        const following = next.blocks.slice(deletedIndex)
        for (const [collection, field, label] of [
            ['shafts', 'first_shaft', 'Вал'],
            ['fulcrums', 'first_fulcrum', 'Опора'],
        ] as const) {
            const rows = next[collection]
            const blockId = (row: DraftItem) => itemBlock(unit, row)
            let number =
                Math.max(
                    0,
                    ...next.blocks.slice(0, deletedIndex).map((block) => Number(block[field]) || 0),
                    ...rows
                        .filter((row) => preceding.has(blockId(row)))
                        .map((row) => Number(row.number) || 0),
                ) + 1
            const changed = new Map<string, DraftItem>()
            for (const block of following) {
                const items = rows.filter((row) => row.id !== '__fp__' && blockId(row) === block.id)
                const first = number
                next.blocks = next.blocks.map((row) =>
                    row.id === block.id ? {...row, [field]: String(first)} : row,
                )
                for (const item of items) {
                    changed.set(item.id, {
                        ...item,
                        number: String(number),
                        ...(item.name === `${label} ${textValue(item.number)}`
                            ? {name: `${label} ${number}`}
                            : {}),
                    })
                    number++
                }
                if (!items.length) number++
            }
            next[collection] = rows.map((row) => changed.get(row.id) ?? row)
        }
    }
    return next
}
