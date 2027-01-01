import {bearingFulcrumId, nestedItems} from '@/entities/aggregate'

import {sameConfiguration} from '../utils/configuration'
import {defectFulcrumIds, independentStates} from '../utils/defect-fulcrums'
import {referenceValue, textValue, type DraftItem} from '../utils/utils'
import type {AggregateDraft} from './aggregate-draft-api'

// Редактор и диагностика могут вернуть одну связь в разных полях.
function link(primary: unknown, alias: unknown) {
    const first = referenceValue(primary)
    const second = referenceValue(alias)
    if (first && second && first !== second)
        throw Error('После записи обнаружены противоречивые ссылки.')
    return first || second
}

function ordered(value: unknown) {
    const rows: unknown = typeof value === 'string' ? JSON.parse(value) : value
    if (rows != null && !Array.isArray(rows))
        throw Error('После записи не удалось проверить состав.')
    return nestedItems(rows)
        .filter((row) => row.id !== '__fp__')
        .sort((a, b) => a.id.localeCompare(b.id))
}

function position(row: DraftItem) {
    return {id: row.id, block: referenceValue(row.block), placement: row.placement ?? null}
}

// API может продублировать в разметке номер и координаты из самой опоры.
// Сохраняем при сравнении все отличия, включая метки неизвестных опор.
function placements(raw: unknown, points: DraftItem[]) {
    if (raw == null || (Array.isArray(raw) && !raw.length)) return {}
    if (typeof raw !== 'object' || Array.isArray(raw))
        throw Error('После записи повреждена разметка опор.')
    const byId = new Map(points.map((point) => [point.id, point]))
    const result = new Map<string, unknown>()
    for (const [id, value] of Object.entries(raw)) {
        const point = byId.get(id)
        if (!point || !value || typeof value !== 'object' || Array.isArray(value)) {
            result.set(id, value)
            continue
        }
        // В старой разметке координаты лежали прямо в записи без поля placement.
        const entry: Record<string, unknown> =
            'number' in value || 'placement' in value || !Object.keys(value).length
                ? {...value}
                : {placement: value}
        if (textValue(point.number) && textValue(entry.number) === textValue(point.number))
            delete entry.number
        if (point.placement != null && sameConfiguration(entry.placement, point.placement))
            delete entry.placement
        if (Object.keys(entry).length) result.set(id, entry)
    }
    return Object.fromEntries(result)
}

/** Состав и связи для сверки повторного чтения после удаления или изменения номеров. */
export function topology(unit: AggregateDraft) {
    const marker = unit.shafts.find((row) => row.id === '__fp__')
    const shafts = ordered(unit.shafts)
    const children = new Map<string, string[]>()
    for (const shaft of shafts) {
        const master = link(shaft.drivingShaft, shaft.masterShaftId)
        if (!master) continue
        const ids = children.get(master) ?? []
        ids.push(shaft.id)
        children.set(master, ids)
    }
    const byId = new Map(shafts.map((shaft) => [shaft.id, shaft]))
    return {
        blocks: ordered(unit.blocks).map((row) => ({
            ...position(row),
            number: textValue(row.blockNumber ?? row.number),
            firstShaft: textValue(row.first_shaft),
            firstFulcrum: textValue(row.first_fulcrum),
        })),
        shafts: shafts.map((row) => ({
            ...position(row),
            number: textValue(row.number),
            master: link(row.drivingShaft, row.masterShaftId),
            transmission: link(row.transmission, row.transmissionId),
            slaves: (Array.isArray(row.slaveShaftIds)
                ? row.slaveShaftIds.map(referenceValue)
                : (children.get(row.id) ?? [])
            ).sort(),
        })),
        fulcrums: ordered(unit.fulcrums).map((row) => {
            const shaft = referenceValue(row.shaft)
            return {
                ...position(row),
                number: textValue(row.number),
                shaft,
                block: referenceValue(row.block) || referenceValue(byId.get(shaft)?.block),
            }
        }),
        transmissions: ordered(unit.transmissions).map((row) => ({
            ...position(row),
            block: link(row.block, row.blockId),
            type: link(row.type, row.kind),
            master: link(row.master, row.masterShaftId),
            slave: link(row.slave, row.slaveShaftId),
        })),
        bearings: ordered(unit.bearings).map((row) => ({
            id: row.id,
            fulcrum: bearingFulcrumId(row),
            catalogItemId: textValue(row.catalogItemId),
            rawTargetNo: textValue(row.rawTargetNo),
        })),
        defects: ordered(unit.possible_defects).map((row) => ({
            id: row.id,
            block: referenceValue(row.block),
            active: row.is_active ?? true,
            rule: textValue(row.diag_state_id),
            processor: textValue(row.selectedProcessorSourceId ?? row.processorSourceId),
            fulcrums: defectFulcrumIds(row),
        })),
        states: ordered(independentStates(unit)).map((row) => ({
            id: row.id,
            block: referenceValue(row.blockId),
            name: textValue(row.stateName),
            processor: textValue(row.processorSourceId),
            version: textValue(row.processorSourceSha256),
            fulcrums: defectFulcrumIds(row),
        })),
        supplements: ordered(unit.supplements).map((row) => {
            const shaft = link(row.shaft, row.shaftId)
            return {
                ...position(row),
                shaft,
                block: referenceValue(row.block) || referenceValue(byId.get(shaft)?.block),
                type: referenceValue(row.kind) || referenceValue(row.type),
            }
        }),
        placements: placements(marker?._fulcrum_placements, unit.fulcrums),
        texts: marker?._texts ?? [],
    }
}

/** Проверяет фактический состав и связи после удаления блока, вала или отдельной опоры. */
export function verifyShaftRemoval(
    original: AggregateDraft,
    draft: AggregateDraft,
    saved: AggregateDraft,
) {
    const blocks = new Set(draft.blocks.map((row) => row.id))
    const blocksRemoved = original.blocks.some((row) => !blocks.has(row.id))
    const remaining = new Set(draft.shafts.map((row) => row.id))
    const shaftsRemoved = original.shafts.some(
        (row) => row.id !== '__fp__' && !remaining.has(row.id),
    )
    const points = new Set(draft.fulcrums.map((row) => row.id))
    const removed =
        blocksRemoved ||
        shaftsRemoved ||
        original.fulcrums.some((row) => row.id !== '__fp__' && !points.has(row.id))
    if (removed && !sameConfiguration(topology(draft), topology(saved)))
        throw Error(
            `После удаления ${blocksRemoved ? 'блока' : shaftsRemoved ? 'вала' : 'опоры'} состав или связи отличаются от отправленных.`,
        )
    return removed
}
