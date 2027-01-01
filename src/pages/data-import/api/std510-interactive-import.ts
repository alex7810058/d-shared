import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

export const std510RecordAddressSchema = z.object({
    uid: z.int().positive(),
    pointNo: z.int().positive(),
    directionCode: z.int(),
})
export const std510ImportRecordSchema = z.object({
    sourceKey: z.string().min(1),
    source: z.object({unitId: z.string().nullable(), pointNo: z.int(), directionCode: z.int()}),
    proposedTarget: std510RecordAddressSchema.extend({unitId: z.string()}).nullable(),
    status: z.enum(['READY', 'SKIPPED', 'DECISION_REQUIRED', 'SAVED', 'ALREADY_SAVED']),
    reason: z.string().nullable(),
    targetIssue: z.string().nullable(),
    conflict: z.string().nullable(),
    deviceCivilTime: z.string(),
    sourceRouteNumber: z.number().nullable(),
    sourcePointIndex: z.number().nullable(),
    sourceReadMode: z.string().nullable(),
    functionTypeCode: z.int(),
    measurementModeCode: z.int(),
    unitsCode: z.int(),
    upperFrequencyHz: z.number().optional(),
    filterFrequencyHz: z.number().nullish(),
    sampleCount: z.int().nonnegative().nullish(),
})
const recordScope = z.enum(['all', 'unresolved'])
export const std510ImportReportSchema = z.object({
    deviceType: z.literal('STD510'),
    hubUid: z.string(),
    snapshotSha256: z.string().regex(/^[a-f0-9]{64}$/i),
    previewSha256: z.string().regex(/^[a-f0-9]{64}$/i),
    status: z.string(),
    sourceReadStatus: z.string(),
    unassignedFrameCount: z.int().nonnegative(),
    measurementCount: z.int().nonnegative(),
    unresolvedCount: z.int().nonnegative(),
    skippedCount: z.int().nonnegative(),
    recordScope,
    totalRecords: z.int().nonnegative(),
    offset: z.int().nonnegative(),
    limit: z.int().positive(),
    nextOffset: z.int().nonnegative().nullable(),
    databaseWrite: z.boolean(),
    excludedFrames: z
        .array(
            z.object({
                routeNumber: z.int(),
                mode: z.string(),
                pointIndex: z.int(),
                reason: z.string(),
            }),
        )
        .default([]),
    records: z.array(std510ImportRecordSchema),
})
export type Std510Decision =
    | {sourceKey: string; action: 'skip'}
    | {sourceKey: string; action: 'save'; target: z.infer<typeof std510RecordAddressSchema>}
export type Std510RecordScope = z.infer<typeof recordScope>
export type Std510ImportRequest = {
    hubUid: string
    snapshotSha256: string
    decisions: Std510Decision[]
    acceptPartial: boolean
    offset: number
    recordScope: Std510RecordScope
}
export type Std510ImportReport = z.infer<typeof std510ImportReportSchema>

function send(method: string, input: Std510ImportRequest, expectedPreviewSha256?: string) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method,
            data: {
                deviceType: 'STD510',
                ...input,
                limit: 100,
                ...(expectedPreviewSha256 ? {expectedPreviewSha256} : {}),
            },
        },
        (data) => {
            const result = parseSchema(std510ImportReportSchema, data)
            if (
                result.hubUid.toLowerCase() !== input.hubUid.toLowerCase() ||
                result.snapshotSha256.toLowerCase() !== input.snapshotSha256.toLowerCase() ||
                result.offset !== input.offset ||
                result.recordScope !== input.recordScope ||
                (expectedPreviewSha256 !== undefined &&
                    result.previewSha256.toLowerCase() !== expectedPreviewSha256.toLowerCase())
            )
                throw new Error('Ответ относится к другому снимку или странице')
            return result
        },
        {timeoutMs: config.dataImport.operatorTimeoutMs},
    )
}

/** Проверяет и сохраняет решения для неизменного снимка СТД-510. */
export const std510InteractiveImport = {
    preview: (input: Std510ImportRequest) =>
        send(apiMethods.portableModelSourceInteractiveImportPreviewRequest, input),
    apply: (input: Std510ImportRequest, sha: string) =>
        send(apiMethods.portableModelSourceInteractiveImportApplyRequest, input, sha),
}
