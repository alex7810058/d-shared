import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'

import {toDspSelector, type DspRecord} from '../model/calculations'
import type {
    CanonicalAcousticPeriod,
    OperationsSpectraEntry,
} from '../model/canonical-acoustics'

const axisSchema = z
    .object({
        origin: z.number().nullable(),
        step: z.number().nullable(),
        unit: z.string().nullable(),
        source: z.string().optional(),
    })
    .loose()

const sourceRecordSchema = z.object({
    source: z.string(),
    recordKind: z.string(),
    recordId: z.number(),
    ts: z.string().nullable(),
    objectIdKnown: z.boolean(),
    objectId: z.string().nullable(),
    payloadSha256: z.string().nullable(),
})

const resultItemSchema = z.object({
    resultIndex: z.number(),
    sourceIndex: z.number(),
    sourceRecord: sourceRecordSchema,
    pointNo: z.number().nullable(),
    direction: z.number().nullable(),
    acsType: z.number().nullable(),
    acsMode: z.number().nullable(),
    units: z.number().nullable(),
    scale: z.number().nullable(),
    devType: z.number().nullable(),
    upperFreq: z.number().nullable(),
    numAvg: z.number().nullable(),
    filterFreq: z.number().nullable(),
    comment: z.string().nullable(),
    sampleCount: z.number().int().nonnegative(),
    phaseCount: z.number().int().nonnegative(),
    payloadSha256: z.string(),
    phaseSha256: z.string(),
    axis: axisSchema,
    completedSteps: z.array(z.unknown()),
    calculated: z.boolean(),
})

const inlineValueSchema = z.object({
    sampleCount: z.number().int().nonnegative(),
    encoding: z.literal('float64le-base64'),
    payloadBase64: z.string(),
    payloadSha256: z.string(),
})

const inlineResultSchema = z.object({
    resultIndex: z.number(),
    values: inlineValueSchema,
    phases: inlineValueSchema.nullable(),
})

const failureSchema = z.object({
    sourceIndex: z.number(),
    stepIndex: z.number(),
    processorId: z.string(),
    reason: z.string(),
})

const collectionPreviewSchema = z
    .object({
        groupSaveSupported: z.boolean().optional(),
        sourceScope: z.string().optional(),
    })
    .loose()
    .optional()

/** Элемент графика в Data.display (F12): серия над результатами сборки. */
const displaySeriesItemSchema = z
    .object({
        resultIndices: z.array(z.number()).optional(),
        representation: z.string().optional(),
        sampleCount: z.number().int().nonnegative(),
        encoding: z.literal('float64le-base64'),
        payloadBase64: z.string(),
        payloadSha256: z.string(),
        axis: axisSchema,
        units: z.number().nullable().optional(),
        scale: z.number().nullable().optional(),
        yUnit: z.string().nullable().optional(),
        zeroIndex: z.number().nullable().optional(),
        phaseSource: z.string().nullable().optional(),
    })
    .loose()

/** График над результатами сборки: DISPLAY_READY или нефатальный DISPLAY_BLOCKED. */
const displaySchema = z
    .object({
        status: z.enum(['DISPLAY_READY', 'DISPLAY_BLOCKED']),
        kind: z.string(),
        options: z.record(z.string(), z.unknown()).optional(),
        reason: z.string().optional(),
        seriesCount: z.number().optional(),
        series: z.array(displaySeriesItemSchema).optional(),
    })
    .loose()
    .optional()

const runDspAssemblyResponseSchema = z.object({
    contractVersion: z.number(),
    status: z.enum(['PREVIEW_READY', 'PARTIAL', 'BLOCKED']),
    runId: z.string().nullable(),
    expiresAt: z.string().nullable(),
    uid: z.number(),
    unitId: z.string(),
    assemblyId: z.number(),
    assemblyRevision: z.number(),
    assemblyTypeCode: z.number(),
    hubId: z.string(),
    processId: z.number(),
    sourceCount: z.number(),
    sourceRecords: z.array(sourceRecordSchema),
    resultCount: z.number(),
    results: z.array(resultItemSchema),
    inlineResults: z.array(inlineResultSchema),
    failures: z.array(failureSchema),
    apiReadCalls: z.number(),
    legacyNumericParityProven: z.boolean(),
    databaseWritePerformed: z.boolean(),
    saveSupported: z.boolean(),
    cacheRetained: z.boolean(),
    collectionPreview: collectionPreviewSchema,
    resultMode: z.literal('inline'),
    oneRequest: z.boolean(),
    transferComplete: z.boolean(),
    display: displaySchema,
})

export type DspResultAxis = z.infer<typeof axisSchema>
export type DspSourceRecord = z.infer<typeof sourceRecordSchema>
export type DspResultItem = z.infer<typeof resultItemSchema>
export type DspInlineValue = z.infer<typeof inlineValueSchema>
export type DspInlineResult = z.infer<typeof inlineResultSchema>
export type DspFailure = z.infer<typeof failureSchema>
export type DspDisplaySeriesItem = z.infer<typeof displaySeriesItemSchema>
export type DspDisplay = z.infer<typeof displaySchema>
export type RunDspAssemblyResponse = z.infer<typeof runDspAssemblyResponseSchema>

export interface RunDspAssemblyDisplay {
    kind: string
    options: Record<string, unknown>
}

export type RunDspAssemblyInput = {
    uid: number
    unitId: string
    assemblyId: number
    expectedRevision: number
    periods?: CanonicalAcousticPeriod[]
    /** График над результатами сборки (F12 display). Если не задан — вернуть сырой primary. */
    display?: RunDspAssemblyDisplay
} & (
    | {records: DspRecord[]; entries?: OperationsSpectraEntry[]}
    | {records?: DspRecord[]; entries: OperationsSpectraEntry[]}
)

/**
 * Запускает ручной DSP-расчёт одной сборкой на выбранных записях.
 * resultMode: "inline" — результат возвращается в ответе, без сохранения.
 * При display график возвращается в Data.display.series (F12).
 * Timeout не меньше 150 с согласно контракту.
 */
export async function runDspAssembly(
    input: RunDspAssemblyInput,
    signal?: AbortSignal,
): Promise<RunDspAssemblyResponse> {
    const records = input.records ?? input.entries?.map((entry) => toDspSelector(entry, input.periods))
    if (!records || records.length === 0) throw new Error('Не заданы записи для runDspAssembly')
    if (!Number.isSafeInteger(input.uid) || input.uid <= 0) {
        throw new Error('Некорректный uid агрегата')
    }
    if (!input.unitId) throw new Error('Не задан unitId агрегата')
    if (!Number.isSafeInteger(input.assemblyId) || input.assemblyId <= 0) {
        throw new Error('Некорректный assemblyId')
    }
    if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) {
        throw new Error('Некорректный expectedRevision')
    }

    const response = await diezApi.request<RunDspAssemblyResponse>(
        {
            iface: apiIfaces.diaes,
            method: 'runDspAssembly',
            data: {
                uid: input.uid,
                unitId: input.unitId,
                assemblyId: input.assemblyId,
                expectedRevision: input.expectedRevision,
                resultMode: 'inline',
                records,
                ...(input.display !== undefined ? {display: input.display} : {}),
            },
        },
        (raw) => runDspAssemblyResponseSchema.parse(raw),
        {timeoutMs: 150_000, isCurrent: () => !signal?.aborted},
    )
    signal?.throwIfAborted()
    return response
}
