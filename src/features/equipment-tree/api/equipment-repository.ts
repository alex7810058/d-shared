import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {EquipmentRepository} from '../model/equipment'
import {parseEquipmentList} from '../utils/utils'
import {parseUnitPlacementList} from './equipment-dto-parser'

const legacyTreeStateSchema = z.object({
    contractVersion: z.literal(1),
    uid: z.number().int(),
    available: z.literal(true),
    imageIndex: z.number().int().min(1).max(8),
    strengthLevel: z.number().int().min(0).max(3),
    probabilityLevel: z.number().int().min(0).max(3),
    diagnosisRunId: z.string().regex(/^[1-9]\d*$/),
    latestPersistedDiagnosisTimestamp: z.iso.datetime(),
    contributingDefects: z
        .array(
            z.object({
                name: z.string().trim().min(1),
                probabilityPercent: z.number().min(0).max(100),
                strength: z.number().nonnegative(),
                isMaxProbability: z.boolean(),
                isMaxStrength: z.boolean(),
            }),
        )
        .catch([]),
})

type Levels = z.infer<typeof legacyTreeStateSchema>
type Batch = {ids: Set<number>; result: Promise<Map<number, Levels>>}
const pending = new WeakMap<object, Batch>()

async function loadLevels(ids: number[]) {
    const single = ids.length === 1
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getLegacyTreeState,
            data: single
                ? {uid: ids[0], latestDiagnosisOnly: true}
                : {uids: ids, latestDiagnosisOnly: true},
        },
        (data) => {
            const levels = new Map<number, Levels>()
            for (const row of single ? [data] : z.array(z.unknown()).parse(data)) {
                const parsed = legacyTreeStateSchema.safeParse(row)
                if (parsed.success) levels.set(parsed.data.uid, parsed.data)
            }
            return levels
        },
    )
}

/** Собирает строки одного прохода React, сохраняя отдельный кэш для каждого агрегата. */
export async function getEquipmentDiagnosticLevels(uid: number, client: object) {
    let batch = pending.get(client)
    if (!batch || batch.ids.size >= 64) {
        const ids = new Set<number>()
        const result = Promise.resolve().then(() => {
            if (pending.get(client)?.ids === ids) pending.delete(client)
            return loadLevels([...ids])
        })
        batch = {ids, result}
        pending.set(client, batch)
    }
    batch.ids.add(uid)
    return (await batch.result).get(uid) ?? null
}

export const equipmentRepository: EquipmentRepository = {
    getPlacements: () =>
        diezApi.request({iface: apiIfaces.unitPlacement, method: apiMethods.getList}, (data) =>
            parseEquipmentList(parseUnitPlacementList(data), 'placement'),
        ),
    getUnits: () =>
        diezApi.request({iface: apiIfaces.unit, method: apiMethods.getList}, (data) =>
            parseEquipmentList(data, 'unit'),
        ),
}
