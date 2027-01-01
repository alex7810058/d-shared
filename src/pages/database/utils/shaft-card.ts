import type {AggregateDraft} from '../api/aggregate-draft-api'
import {cancelNewFulcrums} from './cancel-fulcrums'
import {sameConfiguration} from './configuration'
import {patchItem} from './draft-patch-item'
import {removeItem} from './draft-remove-item'
import {referenceValue, shaftCalculationModes, textValue, type DraftItem} from './utils'

function occupied(unit: AggregateDraft, transmission: DraftItem, shaftId: string) {
    const slave = referenceValue(transmission.slave) || referenceValue(transmission.slaveShaftId)
    return (
        (slave && slave !== shaftId) ||
        unit.shafts.some(
            (shaft) =>
                shaft.id !== shaftId &&
                (referenceValue(shaft.transmission) === transmission.id ||
                    referenceValue(shaft.transmissionId) === transmission.id),
        )
    )
}

/** Подготавливает связи и варианты выбора для карточки вала. */
export function shaftCardOptions(unit: AggregateDraft, item: DraftItem) {
    const driven = unit.shafts.filter((shaft) => referenceValue(shaft.drivingShaft) === item.id)
    const shafts = unit.shafts.filter(
        (shaft) =>
            shaft.id !== '__fp__' &&
            shaft.id !== item.id &&
            unit.blocks.some((block) => block.id === shaft.block),
    )
    const transmissions = unit.transmissions.filter(
        (transmission) =>
            transmission.id !== '__fp__' &&
            transmission.block === item.block &&
            !occupied(unit, transmission, item.id),
    )
    const selectedMode = shaftCalculationModes.find((mode) => mode === item.calculationMode)
    const storedMode =
        typeof item.sfMode === 'number' ? shaftCalculationModes[item.sfMode] : undefined
    return {
        calculationMode: selectedMode ?? storedMode ?? 'without_supports',
        drivenNames: driven
            .map((shaft) => textValue(shaft.name) || `Вал ${textValue(shaft.number)}`)
            .join(', '),
        shafts: [
            {value: '', label: 'Без ведущего вала'},
            ...shafts.map((shaft) => ({
                value: shaft.id,
                label: `${textValue(shaft.name) || `Вал ${textValue(shaft.number)}`} / ${textValue(unit.blocks.find((block) => block.id === shaft.block)?.name)}`,
            })),
        ],
        transmissions: [
            {value: '', label: 'Без передачи'},
            ...transmissions.map((transmission) => ({
                value: transmission.id,
                label: textValue(transmission.name) || transmission.id,
            })),
        ],
    }
}

function restoreLinks(item: DraftItem, saved: DraftItem, keys: string[]) {
    const restored = {...item}
    for (const key of keys) {
        if (Object.hasOwn(saved, key)) restored[key] = saved[key]
        else delete restored[key]
    }
    return restored
}

/** Прежняя связь может храниться только в полях диагностики. */
function restoreDrivenShafts(unit: AggregateDraft, id: string, added: AggregateDraft) {
    let next = unit
    for (const shaft of unit.shafts) {
        if (referenceValue(shaft.drivingShaft) !== id) continue
        const previous = added.shafts.find((row) => row.id === shaft.id)
        if (!previous) continue
        const master =
            referenceValue(previous.drivingShaft) || referenceValue(previous.masterShaftId)
        if (master && !unit.shafts.some((row) => row.id === master)) continue
        const transmission =
            referenceValue(previous.transmission) || referenceValue(previous.transmissionId)
        if (
            transmission !==
            (referenceValue(shaft.transmission) || referenceValue(shaft.transmissionId))
        ) {
            next = patchItem(next, 'shafts', shaft.id, 'drivingShaft', master || null)
            continue
        }
        const original = added.transmissions.find((row) => row.id === transmission)
        next = {
            ...next,
            shafts: next.shafts.map((row) =>
                row.id === shaft.id
                    ? restoreLinks(row, previous, ['drivingShaft', 'masterShaftId'])
                    : row,
            ),
            transmissions: next.transmissions.map((row) =>
                original && row.id === transmission && !occupied(next, row, shaft.id)
                    ? restoreLinks(row, original, [
                          'master',
                          'slave',
                          'masterShaftId',
                          'slaveShaftId',
                      ])
                    : row,
            ),
        }
    }
    return next
}

/**
 * При отмене исчезают две опоры, созданные вместе с валом, даже если их уже отвязали.
 * У соседних элементов возвращаем только связи, указывающие на отменяемый вал.
 */
export function cancelNewShaft(
    unit: AggregateDraft,
    id: string,
    added: AggregateDraft,
): AggregateDraft {
    const points = new Map(added.fulcrums.map((row) => [row.id, row]))
    const created = new Set(
        added.fulcrums.filter((row) => referenceValue(row.shaft) === id).map((row) => row.id),
    )
    const exists = (value: unknown) => unit.shafts.some((row) => row.id === referenceValue(value))
    let next: AggregateDraft = {
        ...unit,
        fulcrums: unit.fulcrums.map((point) => {
            if (created.has(point.id) || referenceValue(point.shaft) !== id) return point
            const previous = points.get(point.id)
            if (!previous || (referenceValue(previous.shaft) && !exists(previous.shaft)))
                return {...point, block: unit.shafts.find((row) => row.id === id)?.block, shaft: ''}
            return {...point, shaft: previous.shaft}
        }),
    }
    next = restoreDrivenShafts(next, id, added)
    next = cancelNewFulcrums(next, created, added)
    const result = removeItem(next, 'shafts', id)
    if (
        added.supplements == null &&
        Array.isArray(result.supplements) &&
        !result.supplements.length
    )
        result.supplements = added.supplements
    return result
}

/** Возвращает значения полей существующего вала, если его прежние связи ещё доступны. */
export function cancelShaftDraft(
    unit: AggregateDraft,
    id: string,
    snapshot: DraftItem | null,
): AggregateDraft {
    let next = unit
    if (snapshot) {
        const driving =
            referenceValue(snapshot.drivingShaft) || referenceValue(snapshot.masterShaftId)
        const removed = driving && !unit.shafts.some((shaft) => shaft.id === driving)
        const previous =
            referenceValue(snapshot.transmission) || referenceValue(snapshot.transmissionId)
        const transmission = unit.transmissions.find((row) => row.id === previous)
        const unavailable = previous && (!transmission || occupied(unit, transmission, id))
        const restored = {...snapshot}
        if (removed) restored.drivingShaft = null
        if (removed || unavailable) restored.transmission = null
        for (const key of ['name', 'drivingShaft', 'transmission', 'calculationMode']) {
            const current = next.shafts.find((shaft) => shaft.id === id)
            if (!sameConfiguration(current?.[key], restored[key]))
                next = patchItem(next, 'shafts', id, key, restored[key])
        }
        if (!removed) {
            for (const key of ['masterShaftId', 'transmissionId']) {
                if (key === 'transmissionId' && unavailable) continue
                if (Object.hasOwn(snapshot, key))
                    next = patchItem(next, 'shafts', id, key, snapshot[key])
            }
        }
    }
    return next
}
