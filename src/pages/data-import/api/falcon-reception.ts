import {sha256} from '@noble/hashes/sha256'
import {bytesToHex} from '@noble/hashes/utils'
import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

import {encodeReceptionChunk} from '../utils/encode-reception-chunk'
import type {FalconTarget} from './falcon-exchange'

const text = z.string().min(1)
const count = z.int().nonnegative()
const hash = z.string().regex(/^[\da-f]{64}$/i)
const transferToken = z.string().regex(/^[\da-f]{32}$/i)
const chunkSize = z.literal(128 * 1024)
const device = z.object({deviceType: z.literal('Falcon')})
const session = device.extend({receptionId: text})
const preview = session
    .extend({
        hubUid: text,
        collectPath: text.nullish(),
        routeLocation: text.nullish(),
        archivePath: text.nullish(),
        sourceFormat: text.optional(),
        status: z.enum(['NO_MEASUREMENTS', 'AGGREGATE_BINDING_REQUIRED', 'IMPORT_READY']),
        databaseWrite: z.literal(false),
        expiresAt: z.iso.datetime(),
        measurementCount: count,
        spectrumCount: count,
        signalCount: count,
        scalarCount: count,
        contourCount: count.default(0),
        boundMeasurementCount: count,
        owners: z.array(
            z.object({
                sourceAggregate: text,
                measurementCount: z.int().positive(),
                uid: positiveIdSchema.nullable(),
                unitId: text.nullable(),
                status: z.enum(['MATCHED', 'NOT_FOUND', 'AMBIGUOUS']),
            }),
        ),
        routeBinding: z
            .object({
                measureRouteId: positiveIdSchema,
                bindings: z.array(z.object({sourceKey: text, routeFunctionId: positiveIdSchema})),
            })
            .optional(),
    })
    .refine(
        (report) =>
            new Set(report.owners.map((owner) => owner.sourceAggregate)).size ===
                report.owners.length &&
            report.owners.reduce((total, owner) => total + owner.measurementCount, 0) ===
                report.measurementCount &&
            (report.measurementCount === 0) === (report.status === 'NO_MEASUREMENTS'),
    )

const uploaded = device.extend({
    status: z.literal('UPLOAD_STARTED'),
    hubUid: text,
    uploadToken: transferToken,
    chunkSize,
})
const uploadChunk = device.extend({
    status: z.literal('UPLOADED'),
    uploadToken: transferToken,
    nextOffset: count,
})
const saved = session.extend({
    status: z.literal('IMPORTED'),
    databaseWrite: z.literal(true),
    measurementCount: count,
    insertedCount: count,
    existingCount: count,
    readbackCount: count,
})
const exported = session.extend({
    status: z.literal('EXPORTED'),
    fileName: text
        .regex(/^[^/\\:]+\.opd$/i)
        .refine((value) => Array.from(value).every((char) => char.charCodeAt(0) >= 32)),
    exportToken: transferToken,
    byteCount: z.int().positive(),
    sha256: hash,
    chunkSize,
})
const exportChunk = session.extend({
    exportToken: transferToken,
    offset: count,
    byteCount: count,
    complete: z.boolean(),
    dataBase64: text,
})

const recordsPage = session.extend({
    offset: count,
    measurementCount: count,
    records: z.array(
        z.object({
            sourceKey: text,
            sourceAggregate: text,
            pointNo: z.int(),
            directionCode: z.int(),
            functionTypeCode: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
            measurementModeCode: z.int(),
            unitsCode: z.int(),
            upperFrequencyHz: z.number(),
            measurementTime: text,
            sampleSize: count,
            scalarValue: z.number().nullable(),
            opdScale: z.int().optional(),
            opdDeviceType: z.int().optional(),
        }),
    ),
})

/** Число измерений в одной странице принятого набора. */
export const falconRecordsPageSize = 50

export type FalconMeasurement = z.infer<typeof recordsPage>['records'][number]
export type FalconPreview = z.infer<typeof preview>
export type FalconDeviceSource = FalconTarget & {routeLocation: string; measureRouteId?: number}
type Current = () => boolean

function request<T>(
    operation: string,
    data: Record<string, unknown>,
    schema: z.ZodType<T>,
    isCurrent?: Current,
) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.falconReceptionRequest,
            data: {operation, ...data},
        },
        (value) => parseSchema(schema, value),
        {timeoutMs: config.dataImport.operatorTimeoutMs, isCurrent},
    )
}

async function release(operation: string, data: Record<string, unknown>) {
    await request(operation, data, z.unknown()).catch(() => undefined)
}

async function receiveFromFile(file: File, hubUid: string | undefined, isCurrent: Current) {
    const upload = await request(
        'uploadStart',
        {fileName: file.name, byteCount: file.size, ...(hubUid ? {hubUid} : {})},
        uploaded,
        isCurrent,
    )
    const {uploadToken} = upload
    try {
        for (let offset = 0; offset < file.size; offset += upload.chunkSize) {
            const end = Math.min(file.size, offset + upload.chunkSize)
            const dataBase64 = encodeReceptionChunk(await file.slice(offset, end).arrayBuffer())
            const result = await request(
                'uploadChunk',
                {uploadToken, offset, dataBase64},
                uploadChunk,
                isCurrent,
            )
            if (result.uploadToken !== uploadToken || result.nextOffset !== end)
                throw new Error('Hub не подтвердил загрузку блока файла Falcon')
        }
        const report = await request('receive', {uploadToken}, preview, isCurrent)
        if (report.hubUid === upload.hubUid && report.archivePath === file.name) return report
        void release('release', {receptionId: report.receptionId})
        throw new Error('Ответ Falcon относится к другому файлу')
    } finally {
        void release('uploadRelease', {uploadToken})
    }
}

async function receiveFromDevice(source: FalconDeviceSource, isCurrent: Current) {
    const report = await request('receive', source, preview, isCurrent)
    if (
        report.hubUid === source.hubUid &&
        report.collectPath === source.collectPath &&
        report.routeLocation === source.routeLocation &&
        (report.routeBinding?.measureRouteId === source.measureRouteId ||
            (report.contourCount > 0 && !report.routeBinding))
    )
        return report
    void release('release', {receptionId: report.receptionId})
    throw new Error('Ответ Falcon относится к другому маршруту')
}

function selectionData(receptionId: string, selectedAggregates?: string[]) {
    return {receptionId, ...(selectedAggregates === undefined ? {} : {selectedAggregates})}
}

async function save(report: FalconPreview, isCurrent: Current, selectedAggregates?: string[]) {
    const {receptionId} = report
    const selected = selectedAggregates && new Set(selectedAggregates)
    const expectedCount =
        selected === undefined
            ? report.measurementCount
            : report.owners
                  .filter(({sourceAggregate}) => selected.has(sourceAggregate))
                  .reduce((sum, owner) => sum + owner.measurementCount, 0)
    const result = await request(
        'save',
        selectionData(receptionId, selectedAggregates),
        saved,
        isCurrent,
    )
    if (
        result.receptionId !== receptionId ||
        result.measurementCount !== expectedCount ||
        result.insertedCount + result.existingCount !== expectedCount ||
        result.readbackCount !== expectedCount
    )
        throw new Error('Сервер не подтвердил сохранение выбранных измерений Falcon')
    return result
}

async function exportOpd(receptionId: string, isCurrent: Current, selectedAggregates?: string[]) {
    const ticket = await request(
        'export',
        selectionData(receptionId, selectedAggregates),
        exported,
        isCurrent,
    )
    const {exportToken} = ticket
    try {
        if (ticket.receptionId !== receptionId)
            throw new Error('Получен файл другого набора Falcon')
        const chunks: BlobPart[] = []
        const digest = sha256.create()
        for (let offset = 0; offset < ticket.byteCount; offset += ticket.chunkSize) {
            const data = await request(
                'exportChunk',
                {receptionId, exportToken, offset},
                exportChunk,
                isCurrent,
            )
            const bytes = Uint8Array.from(atob(data.dataBase64), (char) => char.charCodeAt(0))
            const count = Math.min(ticket.chunkSize, ticket.byteCount - offset)
            if (
                data.receptionId !== receptionId ||
                data.exportToken !== exportToken ||
                data.offset !== offset ||
                data.byteCount !== count ||
                bytes.length !== count ||
                data.complete !== (offset + count === ticket.byteCount)
            )
                throw new Error('Hub вернул некорректный блок файла Falcon')
            digest.update(bytes)
            chunks.push(bytes)
        }
        if (bytesToHex(digest.digest()) !== ticket.sha256.toLowerCase())
            throw new Error('Контрольная сумма файла Falcon не совпала')
        return {
            fileName: ticket.fileName,
            blob: new Blob(chunks, {type: 'application/octet-stream'}),
        }
    } finally {
        await release('exportRelease', {receptionId, exportToken})
    }
}

async function records(
    {
        receptionId,
        measurementCount,
        selectedAggregates,
    }: Pick<FalconPreview, 'receptionId' | 'measurementCount'> & {selectedAggregates?: string[]},
    offset: number,
) {
    const page = await request(
        'records',
        {...selectionData(receptionId, selectedAggregates), offset},
        recordsPage,
    )
    const selected = selectedAggregates && new Set(selectedAggregates)
    if (
        page.receptionId !== receptionId ||
        page.measurementCount !== measurementCount ||
        page.offset !== offset ||
        page.records.length !== Math.min(falconRecordsPageSize, measurementCount - offset) ||
        (selected && page.records.some((record) => !selected.has(record.sourceAggregate)))
    )
        throw new Error('Сервер вернул другую страницу измерений Falcon')
    return page
}

/** Принимает данные Falcon и выполняет запись и экспорт по идентификатору принятого набора. */
export const falconReceptionApi = {
    receiveFromDevice,
    receiveFromFile,
    records,
    save,
    exportOpd,
    release: (receptionId: string) => release('release', {receptionId}),
}
