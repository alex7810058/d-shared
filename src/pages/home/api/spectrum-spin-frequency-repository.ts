import {z} from 'zod'

import type {SpectraEntry} from '@/features/measurement-selection'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'

const positiveId = z.number().int().positive()
const maxDatabaseInteger = 2_147_483_647

/** Собирает точную ссылку на опору выбранного спектра для расчёта F₀. */
export function selectSpectrumSpinFrequency(entry: SpectraEntry) {
    const {source, uid, period, recordKind, recordId, acsType, pointNo, sourcePointNo} = entry
    if (
        recordKind !== 'vector' ||
        acsType !== 1 ||
        source !== period.source ||
        !Number.isSafeInteger(recordId) ||
        recordId <= 0 ||
        !Number.isSafeInteger(pointNo) ||
        pointNo <= 0 ||
        pointNo > maxDatabaseInteger
    )
        return null

    const identity = {recordKind, recordId, pointNo}
    if (period.source === 'savedMeasurements') {
        if (!period.unitId.trim()) return null
        return {
            selector: {source: period.source, unitId: period.unitId, ...identity},
            ts: period.ts,
            sourcePointNo,
        }
    }

    if (!Number.isSafeInteger(uid) || uid <= 0 || uid > maxDatabaseInteger) return null
    return {selector: {source: period.source, uid, ...identity}, ts: period.ts, sourcePointNo}
}

type SpinFrequencySelection = NonNullable<ReturnType<typeof selectSpectrumSpinFrequency>>

const capabilitiesSchema = z.object({
    methods: z
        .object({[apiMethods.resolveAcousticSpinFrequency]: z.unknown().optional()})
        .optional(),
})

/** Проверяет, объявил ли API возможность расчёта F₀. */
export function getSpectrumSpinFrequencyCapabilities(isCurrent: () => boolean) {
    return diezApi.request(
        {iface: apiIfaces.diaes, method: apiMethods.getCapabilities},
        (data) =>
            capabilitiesSchema.parse(data).methods?.[apiMethods.resolveAcousticSpinFrequency] ===
            true,
        {isCurrent},
    )
}

/** Читает расчётную F₀ и проверяет, что ответ относится к выбранному спектру. */
export function resolveSpectrumSpinFrequency(
    {selector, ts, sourcePointNo}: SpinFrequencySelection,
    isCurrent: () => boolean,
) {
    const {source, recordId, pointNo} = selector
    const identity = z.object({
        contractVersion: z.literal(1),
        source: z.literal(source),
        recordId: z.literal(recordId),
        pointNo: z.literal(pointNo),
        uid: source === 'archive' ? z.literal(selector.uid) : positiveId,
        unitId: source === 'savedMeasurements' ? z.literal(selector.unitId) : z.string().min(1),
        ts: z.literal(ts),
    })
    const response = z.discriminatedUnion('status', [
        identity.extend({
            status: z.literal('available'),
            sourcePointNo: positiveId.refine((value) => value === sourcePointNo),
            spinFrequencyHz: z.number().positive(),
            basis: z.enum(['fixed-bound', 'frequency-scalar', 'spectrum-peak', 'range-midpoint']),
            viaTransmission: z.boolean(),
            reason: z.null(),
            configurationSource: z.enum(['legacy-concrete', 'modern-native']),
            configurationSemanticSha256: z.string().regex(/^[A-F0-9]{64}$/),
        }),
        identity.extend({
            status: z.literal('unavailable'),
            source: identity.shape.source.nullish(),
            recordId: identity.shape.recordId.nullish(),
            pointNo: identity.shape.pointNo.nullish(),
            uid: identity.shape.uid.nullish(),
            unitId: identity.shape.unitId.nullish(),
            ts: identity.shape.ts.nullish(),
            spinFrequencyHz: z.null(),
            basis: z.null(),
            viaTransmission: z.literal(false),
            reason: z.string().min(1),
        }),
    ])

    return diezApi.request(
        {iface: apiIfaces.diaes, method: apiMethods.resolveAcousticSpinFrequency, data: selector},
        (data) => {
            const result = response.safeParse(data)
            if (!result.success) throw new Error('Некорректный ответ API о частоте вращения')
            return result.data
        },
        {isCurrent, timeoutMs: config.diezApi.spinFrequencyTimeoutMs},
    )
}
