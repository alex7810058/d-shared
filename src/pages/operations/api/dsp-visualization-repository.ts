import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'

import type {DspRecord} from '../model/calculations'

const axisSchema = z.object({
    origin: z.number(),
    step: z.number(),
    unit: z.string(),
    kind: z.string().optional(),
})

const seriesItemSchema = z.object({
    sourceIndices: z.array(z.number()),
    sourceRecordIds: z.array(z.number()),
    sourceUnits: z.array(z.number()),
    sampleCount: z.number(),
    encoding: z.literal('float64le-base64'),
    payloadBase64: z.string(),
    payloadSha256: z.string(),
    axis: axisSchema,
    yUnit: z.string(),
    zeroIndex: z.number().nullable(),
    phaseSource: z
        .enum([
            'calculatedFromSignal',
            'calculatedSpectrum',
            'legacyZeroPhasePlaceholder',
            'includesLegacyZeroPhasePlaceholder',
            'calculatedFromSignals',
            'calculatedFromSpectraOrSignals',
        ])
        .nullable(),
})

const sourceRecordSchema = z.object({
    source: z.string(),
    recordKind: z.string(),
    recordId: z.number(),
})

const getDspVisualizationResponseSchema = z.object({
    status: z.literal('VISUALIZATION_READY'),
    oneRequest: z.boolean(),
    complete: z.boolean(),
    seriesCount: z.number(),
    series: z.array(seriesItemSchema),
    sourceRecords: z.array(sourceRecordSchema),
    kind: z.string(),
    options: z.record(z.unknown()),
    saveSupported: z.literal(false),
    diagnosticEligible: z.literal(false),
    phasePersistence: z.literal(false),
    physicalSynchronizationProven: z.literal(false),
    databaseWritePerformed: z.literal(false),
})

export type VisualizationSeriesItem = z.infer<typeof seriesItemSchema>
export type GetDspVisualizationResponse = z.infer<typeof getDspVisualizationResponseSchema>

export type VisualizationKind =
    | 'phase'
    | 'phaseDifference'
    | 'autocorrelation'
    | 'density'

export interface GetDspVisualizationParams {
    uid: number
    unitId: string
    kind: VisualizationKind
    options: Record<string, unknown>
    records: DspRecord[]
}

/**
 * Получает special visualization одним запросом.
 * Поддерживаются kind: "phase", "phaseDifference", "autocorrelation", "density".
 * Сборка не передаётся — визуализатор работает напрямую с исходными записями.
 */
export function getDspVisualization(
    params: GetDspVisualizationParams,
): Promise<GetDspVisualizationResponse> {
    return diezApi.request<GetDspVisualizationResponse>(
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
    )
}
