import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const record = z.object({
    source: z.literal('savedMeasurements'),
    recordKind: z.enum(['vector', 'scalar']),
    recordId: z.number().int().positive(),
})
const stamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/)
const ready = z.object({
    contractVersion: z.literal(1),
    source: z.literal('savedMeasurements'),
    enabled: z.literal(true),
    readyForFrontend: z.literal(true),
    applyEnabled: z.literal(true),
})
const planSchema = z.object({
    contractVersion: z.literal(1),
    uid: z.number().int().positive(),
    planSha256: z.string().regex(/^[A-F0-9]{64}$/),
    records: z.array(record).min(1).max(500),
    periods: z.array(stamp).optional(),
    affectedPeriods: z
        .array(z.object({ts: stamp, recordCount: z.number().int().positive()}))
        .optional(),
    databaseWritePerformed: z.boolean(),
})
const applyResultSchema = planSchema.extend({
    physicalCount: z.number().int().positive(),
    deletedCount: z.number().int().positive(),
})

export type DeleteRecord = z.infer<typeof record>
export type DeleteSelection =
    | {scope: 'dates'; periods: string[]}
    | {scope: 'records'; records: DeleteRecord[]}
export type DeletePlan = z.infer<typeof planSchema>

/** Запрашивает отдельно подтверждённую готовность удаления по датам и записям. */
export function getAcousticDeleteCapabilities() {
    return diezApi.request({iface: apiIfaces.diaes, method: apiMethods.getCapabilities}, (data) => {
        const parsed = z
            .object({
                acousticDeletion: z
                    .object({
                        recordsScope: z.unknown().optional(),
                        periodScope: z.unknown().optional(),
                    })
                    .optional(),
            })
            .parse(data)
        return {
            records: ready.safeParse(parsed.acousticDeletion?.recordsScope).success,
            dates: ready.safeParse(parsed.acousticDeletion?.periodScope).success,
        }
    })
}

function selector(selection: DeleteSelection) {
    return selection.scope === 'dates'
        ? {source: 'savedMeasurements', periods: selection.periods}
        : {records: selection.records}
}

function sameStrings(a: string[], b: string[]) {
    return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
}

/** Составляет серверный план для точного выбора пользователя. */
export function previewAcousticDelete(uid: number, selection: DeleteSelection) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.deleteAcousticRecords,
            data: {uid, ...selector(selection), apply: false},
        },
        (data) => {
            const plan = planSchema.parse(data)
            if (plan.uid !== uid || plan.databaseWritePerformed)
                throw Error('Некорректный план удаления')
            if (selection.scope === 'dates') {
                if (
                    !plan.periods ||
                    !plan.affectedPeriods?.length ||
                    !sameStrings(plan.periods, selection.periods)
                )
                    throw Error('Некорректный план удаления')
                if (
                    new Set(plan.affectedPeriods.map(({ts}) => ts)).size !==
                        plan.affectedPeriods.length ||
                    plan.affectedPeriods.reduce((n, item) => n + item.recordCount, 0) !==
                        plan.records.length
                )
                    throw Error('Некорректный план удаления')
            } else {
                const key = (item: DeleteRecord) =>
                    `${item.source}:${item.recordKind}:${item.recordId}`
                if (!sameStrings(plan.records.map(key), selection.records.map(key)))
                    throw Error('Некорректный план удаления')
            }
            return plan
        },
    )
}

/** Применяет только план, ранее показанный пользователю. */
export function applyAcousticDelete(uid: number, selection: DeleteSelection, plan: DeletePlan) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.deleteAcousticRecords,
            data: {uid, ...selector(selection), apply: true, expectedPlanSha256: plan.planSha256},
        },
        (data) => {
            const result = applyResultSchema.parse(data)
            if (
                result.uid !== uid ||
                !result.databaseWritePerformed ||
                result.planSha256 !== plan.planSha256 ||
                result.deletedCount !== result.physicalCount ||
                result.deletedCount < plan.records.length
            )
                throw Error('Некорректный ответ удаления')
            return result
        },
    )
}
