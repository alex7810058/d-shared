import {vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import type {AggregateDraft} from '../../api/aggregate-draft-api'
import {removalPreview} from './shaft-removal'

export const original = {
    id: 12,
    name: 'Редуктор',
    deleted_at: null,
    blocks: [{id: 'b', name: 'Блок', first_shaft: '1', first_fulcrum: '1'}],
    shafts: [
        {id: 's1', number: '1', block: 'b'},
        {
            id: 's2',
            number: '2',
            block: 'b',
            drivingShaft: 's1',
            transmission: 't1',
            masterShaftId: 's1',
            transmissionId: 't1',
        },
        {
            id: 's3',
            number: '3',
            block: 'b',
            drivingShaft: 's2',
            transmission: 't2',
            masterShaftId: 's2',
            transmissionId: 't2',
        },
    ],
    transmissions: [
        {id: 't1', block: 'b', master: 's1', slave: 's2', masterShaftId: 's1', slaveShaftId: 's2'},
        {id: 't2', block: 'b', master: 's2', slave: 's3', masterShaftId: 's2', slaveShaftId: 's3'},
    ],
    fulcrums: ['s1', 's2', 's2', 's3'].map((shaft, i) => ({
        id: 'f' + (i + 1),
        shaft,
        block: 'b',
        number: i + 1,
    })),
    bearings: [
        {id: 'p1', name: '6201', fulcrum: 'f1'},
        {id: 'p2', name: '6202', fulcrum: 'f2'},
        {id: 'p3', name: '6203', fulcrumId: 'f3'},
        {id: 'p4', name: '6204', fulcrumId: 'f4'},
    ],
    possible_defects: [
        {
            id: 'd1',
            block: 'b',
            name: 'Износ',
            is_active: true,
            fulcrumIds: ['f4', 'f2', 'f1'],
        },
        {id: 'd2', block: 'b', name: 'Перекос', is_active: false, fulcrumIds: ['f3']},
    ],
}

/** Имитирует запись состава и отдельное сохранение задающего вала. */
export function mockShaftApi(refuse: boolean | string, initial: AggregateDraft = original) {
    let stored = structuredClone(initial)
    let masterShaftNo = 2
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.hub && args.method === apiMethods.prepareAggregateFulcrums) {
            const draft = (args.data as {unit: AggregateDraft}).unit
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrumCount: draft.fulcrums.length,
                fulcrums: draft.fulcrums.map((f) => ({
                    fulcrumId: f.id,
                    blockId: draft.shafts.find((shaft) => shaft.id === f.shaft)?.block ?? f.block,
                    number: f.number,
                })),
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: draft,
            })
        }
        if (args.iface !== apiIfaces.unit) return parse([])
        if (args.method === apiMethods.getList) {
            const row = structuredClone(stored)
            if ((args.data as {blockCopySnapshot?: boolean} | undefined)?.blockCopySnapshot)
                row.blockCopySnapshot = 'a'.repeat(64)
            return parse([row])
        }
        if (args.method === apiMethods.previewShaftRemoval)
            return parse(removalPreview(12, masterShaftNo, args.data))
        if (args.method === apiMethods.update) {
            if (typeof refuse === 'string') throw new ApiResponseError(refuse)
            if (refuse)
                throw new ApiResponseError(
                    'FULCRUM_EXISTING_ID_REMOVAL_REQUIRES_DEPENDENCY_AUDIT: f2',
                )
            const data = args.data as Record<string, unknown>
            const removal = data.shaftRemoval as {shaftIds: string[]} | undefined
            if (removal?.shaftIds.includes('s' + masterShaftNo)) masterShaftNo = 1
            stored = {...stored, ...structuredClone(data)}
            for (const key of ['transmissions', 'bearings', 'possible_defects', 'supplements'])
                if (typeof data[key] === 'string') stored[key] = JSON.parse(data[key])
            return parse({id: 12})
        }
        if (
            args.method === apiMethods.updateProperties ||
            args.method === apiMethods.getProperties
        ) {
            if (args.method === apiMethods.updateProperties)
                masterShaftNo = (args.data as {properties: {masterShaftNo: number}}).properties
                    .masterShaftNo
            return parse({
                contractVersion: 3,
                id: 12,
                properties: {masterShaftNo},
                availableMasterShafts: stored.shafts
                    .filter((s) => s.id !== '__fp__')
                    .map((s) => ({
                        id: s.id,
                        number: Number(s.number),
                    })),
            })
        }
        throw Error('Неожиданный запрос ' + args.method)
    })
    return {request, master: () => masterShaftNo}
}
