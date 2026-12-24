import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'
import type {SpectraEntry} from '@/features/measurement-selection'

import {toDspSelector} from '../model/calculations'

const axisSchema = z.object({
    origin: z.number().nullable(),
    step: z.number().nullable(),
    unit: z.string().nullable(),
    source: z.string().optional(),
})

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
    sampleCount: z.number(),
    phaseCount: z.number(),
    payloadSha256: z.string(),
    phaseSha256: z.string(),
    axis: axisSchema,
    completedSteps: z.array(z.unknown()),
    calculated: z.boolean(),
})

const inlineValueSchema = z.object({
    sampleCount: z.number(),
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
})

export type DspResultAxis = z.infer<typeof axisSchema>
export type DspSourceRecord = z.infer<typeof sourceRecordSchema>
export type DspResultItem = z.infer<typeof resultItemSchema>
export type DspInlineValue = z.infer<typeof inlineValueSchema>
export type DspInlineResult = z.infer<typeof inlineResultSchema>
export type DspFailure = z.infer<typeof failureSchema>
export type RunDspAssemblyResponse = z.infer<typeof runDspAssemblyResponseSchema>

export interface RunDspAssemblyInput {
    uid: number
    unitId: string
    assemblyId: number
    expectedRevision: number
    entries: SpectraEntry[]
}

/**
 * Запускает ручной DSP-расчёт одной сборкой на выбранных записях.
 * resultMode: "inline" — результат возвращается в ответе, без сохранения.
 * Timeout не меньше 150 с согласно контракту.
 */
export function runDspAssembly(
    input: RunDspAssemblyInput,
): Promise<RunDspAssemblyResponse> {
    const records = input.entries.map(toDspSelector)

    return diezApi.request<RunDspAssemblyResponse>(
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
            },
        },
        (raw) => runDspAssemblyResponseSchema.parse(raw),
        {timeoutMs: 150_000},
    )
}
