import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'

import type {DspRecord} from '../model/calculations'

const axisSchema = z
    .object({
        origin: z.number().nullable(),
        step: z.number().nullable(),
        unit: z.string().nullable(),
        kind: z.string().optional(),
    })
    .loose()

const seriesItemSchema = z
    .object({
        sourceIndices: z.array(z.number()),
        sourceRecordIds: z.array(z.number()),
        sourceUnits: z.array(z.number()),
        sampleCount: z.number().int().nonnegative(),
        encoding: z.literal('float64le-base64'),
        payloadBase64: z.string(),
        payloadSha256: z.string(),
        axis: axisSchema,
        yUnit: z.string().nullable(),
        zeroIndex: z.number().nullable(),
        phaseSource: z.string().nullable(),
    })
    .loose()

const sourceRecordSchema = z.object({
    source: z.string(),
    recordKind: z.string(),
    recordId: z.number(),
})

const getDspVisualizationResponseSchema = z.object({
    status: z.literal('VISUALIZATION_READY'),
    oneRequest: z.boolean(),
    complete: z.boolean(),
    seriesCount: z.number().int().nonnegative(),
    series: z.array(seriesItemSchema),
    sourceRecords: z.array(sourceRecordSchema),
    kind: z.string(),
    options: z.record(z.string(), z.unknown()),
    saveSupported: z.literal(false),
    diagnosticEligible: z.literal(false),
    phasePersistence: z.literal(false),
    physicalSynchronizationProven: z.literal(false),
    databaseWritePerformed: z.literal(false),
})

export type VisualizationSeriesItem = z.infer<typeof seriesItemSchema>
export type GetDspVisualizationResponse = z.infer<typeof getDspVisualizationResponseSchema>

/** Kindы standalone-визуализаторов (F12 раздел 8): spectrum и fullSpectrum добавлены в F11C/F11D. */
export type VisualizationKind =
    | 'autocorrelation'
    | 'crossCorrelation'
    | 'phase'
    | 'phaseDifference'
    | 'density'
    | 'orbit'
    | 'bicoherence'
    | 'spectrum'
    | 'fullSpectrum'

export interface GetDspVisualizationParams {
    uid: number
    unitId: string
    kind: VisualizationKind
    options: Record<string, unknown>
    records: DspRecord[]
}

/**
 * Получает special visualization одним запросом без выбранной сборки (F12 раздел 8).
 * При выбранной сборке тот же выбор вида графика маршрутизируется
 * в runDspAssembly.display, а не в этот метод.
 */
export async function getDspVisualization(
    params: GetDspVisualizationParams,
    signal?: AbortSignal,
): Promise<GetDspVisualizationResponse> {
    if (!Number.isSafeInteger(params.uid) || params.uid <= 0) {
        throw new Error('Некорректный uid агрегата')
    }
    if (!params.unitId) throw new Error('Не задан unitId агрегата')
    if (params.records.length === 0) throw new Error('Не заданы записи для getDspVisualization')
    const response = await diezApi.request<GetDspVisualizationResponse>(
        {
            iface: apiIfaces.diaes,
            method: 'getDspVisualization',
            data: {
                uid: params.uid,
                unitId: params.unitId,
                kind: params.kind,
                options: params.options,
                records: params.records,
            },
        },
        (raw) => getDspVisualizationResponseSchema.parse(raw),
        {isCurrent: () => !signal?.aborted},
    )
    signal?.throwIfAborted()
    return response
}
