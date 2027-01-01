import type {AggregateDraft} from '../api/aggregate-draft-api'
import {removeFulcrumAssignments} from './defect-fulcrums'
import {bearingFulcrumId} from './nested-elements'
import {itemBlock, referenceValue, type DraftCollection, type DraftItem} from './utils'

/** Снимает прямые и обратные связи редактора и диагностики с удалёнными валами и передачами. */
export function unlinkShafts(
    unit: AggregateDraft,
    removed: DraftItem[],
    transmissionsToRemove: ReadonlySet<string> = new Set(),
) {
    const ids = new Set(removed.map((row) => row.id))
    const driven = (shaft: DraftItem) =>
        ids.has(referenceValue(shaft.drivingShaft)) || ids.has(referenceValue(shaft.masterShaftId))
    const affected = new Set(transmissionsToRemove)
    for (const shaft of [...removed, ...unit.shafts.filter(driven)]) {
        affected.add(referenceValue(shaft.transmission))
        affected.add(referenceValue(shaft.transmissionId))
    }
    affected.delete('')
    const transmissions = unit.transmissions
        .filter((row) => !transmissionsToRemove.has(row.id))
        .map((row) => {
            if (
                !affected.has(row.id) &&
                !ids.has(referenceValue(row.master)) &&
                !ids.has(referenceValue(row.slave)) &&
                !ids.has(referenceValue(row.masterShaftId)) &&
                !ids.has(referenceValue(row.slaveShaftId))
            )
                return row
            affected.add(row.id)
            // API сохраняет также ссылки для диагностики. Их нельзя оставлять после разрыва пары.
            const next: DraftItem = {...row, master: '', slave: ''}
            delete next.masterShaftId
            delete next.slaveShaftId
            return next
        })
    const shafts = unit.shafts.map((shaft) => {
        const slaves = shaft.slaveShaftIds
        const next =
            Array.isArray(slaves) && slaves.some((value) => ids.has(value))
                ? {...shaft, slaveShaftIds: slaves.filter((value) => !ids.has(value))}
                : shaft
        const linked = driven(shaft)
        if (
            !linked &&
            !affected.has(referenceValue(shaft.transmission)) &&
            !affected.has(referenceValue(shaft.transmissionId))
        )
            return next
        const detached: DraftItem = {
            ...next,
            ...(linked ? {drivingShaft: null} : {}),
            transmission: null,
        }
        if (linked) delete detached.masterShaftId
        delete detached.transmissionId
        return detached
    })
    return {shafts, transmissions}
}

/** Убирает разметку выбывших опор, сохраняя подписи и служебные поля схем. */
export function withoutFulcrumPlacements(
    shafts: DraftItem[],
    removed: ReadonlySet<string>,
    baseline?: DraftItem[],
) {
    return shafts.flatMap((shaft) => {
        const entries = shaft._fulcrum_placements
        if (
            shaft.id !== '__fp__' ||
            !entries ||
            typeof entries !== 'object' ||
            Array.isArray(entries)
        )
            return [shaft]
        const remaining = Object.entries(entries).filter(([id]) => !removed.has(id))
        if (remaining.length === Object.keys(entries).length) return [shaft]
        if (baseline && !remaining.length) {
            const previous = baseline.find((row) => row.id === '__fp__')
            const restored = {...shaft}
            if (
                previous?._fulcrum_placements == null ||
                (Array.isArray(previous._fulcrum_placements) &&
                    !previous._fulcrum_placements.length)
            ) {
                if (previous && Object.hasOwn(previous, '_fulcrum_placements'))
                    restored._fulcrum_placements = previous._fulcrum_placements
                else delete restored._fulcrum_placements
                if (!previous && Object.keys(restored).length === 1) return []
                return [restored]
            }
        }
        return [{...shaft, _fulcrum_placements: Object.fromEntries(remaining)}]
    })
}

/** Удаляет элемент черновика и связанные с валом опоры и довески. */
export function removeItem(
    unit: AggregateDraft,
    collection: DraftCollection,
    id: string,
): AggregateDraft {
    const item = unit[collection].find((row) => row.id === id)
    if (!item || id === '__fp__') throw Error('Элемент недоступен для удаления.')
    if (collection === 'shafts') {
        const points = unit.fulcrums.filter((point) => referenceValue(point.shaft) === id)
        for (const point of points) {
            unit = removeItem(unit, 'fulcrums', point.id)
        }
    }
    const without = {
        ...unit,
        [collection]: unit[collection].filter((row) => row.id !== id),
    }
    if (collection === 'transmissions') {
        without.shafts = without.shafts.map((shaft) => {
            if (
                referenceValue(shaft.transmission) !== id &&
                referenceValue(shaft.transmissionId) !== id
            )
                return shaft
            const detached: DraftItem = {...shaft, transmission: null}
            delete detached.transmissionId
            return detached
        })
        return without
    }
    if (collection === 'shafts') {
        return {
            ...without,
            ...unlinkShafts(without, [item]),
            ...(Array.isArray(unit.supplements)
                ? {
                      supplements: unit.supplements.filter((row) => {
                          const shaft = referenceValue(row?.shaft) || referenceValue(row?.shaftId)
                          return shaft !== id
                      }),
                  }
                : {}),
        }
    }
    if (collection !== 'fulcrums') return without
    const block = itemBlock(unit, item)
    const removed = new Set([id])
    return {
        ...without,
        ...(Array.isArray(unit.bearings)
            ? {
                  bearings: unit.bearings.filter((bearing) => bearingFulcrumId(bearing) !== id),
              }
            : {}),
        ...removeFulcrumAssignments(unit, removed, block),
        shafts: withoutFulcrumPlacements(without.shafts, removed),
    }
}
