import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

import {receiveStdFile} from './std-file-reception'
import {findAttachedStd500Route} from './std500-route-acquisition'

const pointSchema = z.object({
    recordId: z.string().min(1),
    aggregateName: z.string().nullish(),
    pointName: z.string().nullish(),
    fulcrumNo: z.number().nullish(),
    direction: z.string().nullish(),
    timestamp: z.string().nullish(),
    rms: z.number().nullish(),
    actualScalarAcsMode: z.union([z.int(), z.string()]).nullish(),
    actualUnits: z.string().nullish(),
    functionTypeCode: z.int().optional(),
    sampleCount: z.int().positive().optional(),
})
const preparedSchema = z.object({
    batchId: z.string().min(1),
    points: z.array(pointSchema).min(1),
})
const filePreviewSchema = z.object({
    points: z.array(pointSchema).min(1).max(100),
    nextOffset: z.int().positive().nullable(),
})
const pageSchema = z.object({
    fileName: z.string().regex(/^[^\\/:*?"<>|]+\.std$/i),
    byteCount: z.int().positive(),
    pageCount: z.int().positive(),
    pageIndex: z.int().nonnegative(),
    contentBase64: z.base64(),
    contentSha256: z.string().regex(/^[a-f0-9]{64}$/i),
})
const statusSchema = z.object({
    isSuccess: z.boolean(),
    blockReasons: z.array(z.string()).optional(),
})
const timeout = {timeoutMs: config.dataImport.operatorTimeoutMs}
type BatchReference = {uid: number; measureRouteId: number; batchId: string}
type FileBatchReference = {
    source: 'file'
    hubUid: string
    snapshotSha256: string
}
export type Std500ReceptionTarget = {uid: number; pointNo: number; directionCode: number}
export type Std500ReceptionDecision =
    | {action: 'inspect' | 'advance'; target?: Std500ReceptionTarget}
    | {action: 'save' | 'keep' | 'replace'; planSha256: string; target?: Std500ReceptionTarget}
const resolvedDecisionSchema = z.object({
    conflict: z.boolean(),
    planSha256: z.string().regex(/^[A-F0-9]{64}$/),
    persistencePerformed: z.boolean(),
    resolvedTarget: z.object({
        uid: z.int().positive(),
        unitId: z.string().min(1),
        pointNo: z.int().positive(),
        directionCode: z.int(),
    }),
})
const decisionSchema = z.union([
    resolvedDecisionSchema,
    z.object({
        conflict: z.literal(false),
        planSha256: z.null(),
        persistencePerformed: z.literal(false),
        resolvedTarget: z.null(),
        reason: z.string(),
    }),
])
export type Std500ReceptionReview = z.infer<typeof decisionSchema> & {
    target?: Std500ReceptionTarget
}

function requireSuccess(data: unknown) {
    const status = parseSchema(statusSchema, data)
    if (!status.isSuccess)
        throw new Error(status.blockReasons?.join('; ') || 'Операция не подтверждена')
}

export const std500StagedReception = {
    async prepare(includeSignal: boolean) {
        const selection = await findAttachedStd500Route()
        const prepared = await diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.std500ModelReceptionPrepareRequest,
                data: {...selection, includeSignal},
            },
            (data) => {
                requireSuccess(data)
                const batch = parseSchema(preparedSchema, data)
                if (
                    new Set(batch.points.map(({recordId}) => recordId)).size !== batch.points.length
                )
                    throw new Error('Пакет содержит повторяющиеся идентификаторы записей')
                return batch
            },
            timeout,
        )
        return {...selection, ...prepared}
    },

    async readFile(file: File, isCurrent: () => boolean) {
        const source = await receiveStdFile('STD500', file, isCurrent)
        const points: z.infer<typeof pointSchema>[] = []
        let offset: number | null = 0
        while (offset !== null && isCurrent()) {
            const page: z.infer<typeof filePreviewSchema> = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.std500FileReceptionDecideRequest,
                    data: {...source, action: 'view', offset},
                },
                (data) => {
                    requireSuccess(data)
                    return parseSchema(filePreviewSchema, data)
                },
                {...timeout, isCurrent},
            )
            const expectedEnd: number = offset + page.points.length
            if (
                expectedEnd > Math.floor(file.size / 414) ||
                page.points.some(
                    (point, index) => point.recordId !== String(points.length + index + 1),
                ) ||
                (page.nextOffset !== null && page.nextOffset !== expectedEnd)
            )
                throw new Error('Сервер вернул неполный набор записей файла СТД-500')
            points.push(...page.points)
            offset = page.nextOffset
        }
        return {source: 'file' as const, ...source, points}
    },

    async apply({uid, measureRouteId, batchId}: BatchReference, recordId?: string) {
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.std500ModelReceptionApplyRequest,
                data: {uid, measureRouteId, batchId, ...(recordId === undefined ? {} : {recordId})},
            },
            (data) => {
                requireSuccess(data)
                return parseSchema(z.object({persistencePerformed: z.boolean()}), data)
            },
            timeout,
        )
    },

    async decide(
        batch: BatchReference | FileBatchReference,
        recordId: string,
        decision: Std500ReceptionDecision,
    ) {
        const file = 'source' in batch
        const reference = file
            ? {hubUid: batch.hubUid, snapshotSha256: batch.snapshotSha256}
            : {uid: batch.uid, measureRouteId: batch.measureRouteId, batchId: batch.batchId}
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: file
                    ? apiMethods.std500FileReceptionDecideRequest
                    : apiMethods.std500ModelReceptionDecideRequest,
                data: {...reference, recordId, ...decision},
            },
            (data) => {
                requireSuccess(data)
                return parseSchema(file ? decisionSchema : resolvedDecisionSchema, data)
            },
            timeout,
        )
    },

    async exportFile({uid, measureRouteId, batchId}: BatchReference) {
        const loadPage = (pageIndex: number) =>
            diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.std500ModelReceptionExportRequest,
                    data: {uid, measureRouteId, batchId, pageIndex},
                },
                (data) => {
                    requireSuccess(data)
                    return parseSchema(pageSchema, data)
                },
                timeout,
            )
        const first = await loadPage(0)
        const pageSize = 64 * 1024
        if (first.pageCount !== Math.ceil(first.byteCount / pageSize))
            throw new Error('Некорректный размер файла СТД-500')
        const parts: ArrayBuffer[] = []
        for (let index = 0; index < first.pageCount; index++) {
            const page = index === 0 ? first : await loadPage(index)
            const decoded = atob(page.contentBase64)
            if (
                page.pageIndex !== index ||
                page.fileName !== first.fileName ||
                page.byteCount !== first.byteCount ||
                page.pageCount !== first.pageCount ||
                page.contentSha256 !== first.contentSha256 ||
                decoded.length !== Math.min(pageSize, first.byteCount - index * pageSize)
            )
                throw new Error('Не удалось собрать файл СТД-500')
            parts.push(Uint8Array.from(decoded, (byte) => byte.charCodeAt(0)).buffer)
        }
        const blob = new Blob(parts, {type: 'application/octet-stream'})
        if (globalThis.crypto?.subtle) {
            const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
            const hash = Array.from(new Uint8Array(digest), (byte) =>
                byte.toString(16).padStart(2, '0'),
            ).join('')
            if (hash !== first.contentSha256.toLowerCase())
                throw new Error('Контрольная сумма файла СТД-500 не совпала')
        }
        return {blob, fileName: first.fileName}
    },
}

export type Std500DeviceBatch = Awaited<ReturnType<typeof std500StagedReception.prepare>>
export type Std500ReceptionBatch =
    | Std500DeviceBatch
    | Awaited<ReturnType<typeof std500StagedReception.readFile>>
