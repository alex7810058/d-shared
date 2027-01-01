import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

import {encodeReceptionChunk} from '../utils/encode-reception-chunk'
import {std3300ReceptionPacketSchema} from './std3300-reception-packet'

const fileUpload = z.object({
    uploadId: z.uuid(),
    chunkSize: z
        .int()
        .positive()
        .max(64 * 1024),
})
const fileChunk = z.object({receivedBytes: z.int().positive()})
const fileSource = z.object({hubUid: z.uuid(), snapshotSha256: z.string().regex(/^[\da-f]{64}$/i)})
const std3300FileSource = fileSource.extend({packet: std3300ReceptionPacketSchema})
const capabilitySchema = z.object({std500: z.boolean(), std3300: z.boolean()})

const receptionMethods = {
    STD500: apiMethods.std500FileReceptionRequest,
    STD510: apiMethods.std510FileReceptionRequest,
    STD3300: apiMethods.std3300FileReceptionRequest,
} as const

type Family = keyof typeof receptionMethods

/** Уточняет доступность загрузки файла на API независимо от Runtime Hub. */
export function getStdFileReceptionCapabilities() {
    return diezApi.request(
        {iface: apiIfaces.hub, method: apiMethods.getStdFileReceptionCapabilities, data: {}},
        (value) => parseSchema(capabilitySchema, value),
    )
}

function request<T>(
    family: Family,
    operation: string,
    data: Record<string, unknown>,
    schema: z.ZodType<T>,
    isCurrent?: () => boolean,
) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: receptionMethods[family],
            data: {operation, ...data},
        },
        (value) => parseSchema(schema, value),
        {timeoutMs: config.dataImport.operatorTimeoutMs, isCurrent},
    )
}

/** Загружает файл СТД частями и возвращает идентификатор принятого набора. */
export function receiveStdFile(
    family: 'STD3300',
    file: File,
    isCurrent: () => boolean,
): Promise<z.output<typeof std3300FileSource>>
export function receiveStdFile(
    family: 'STD500' | 'STD510',
    file: File,
    isCurrent: () => boolean,
): Promise<z.output<typeof fileSource>>
export async function receiveStdFile(family: Family, file: File, isCurrent: () => boolean) {
    const {uploadId, chunkSize} = await request(
        family,
        'uploadStart',
        {byteCount: file.size},
        fileUpload,
        isCurrent,
    )
    try {
        for (let offset = 0; offset < file.size; offset += chunkSize) {
            const end = Math.min(file.size, offset + chunkSize)
            const dataBase64 = encodeReceptionChunk(await file.slice(offset, end).arrayBuffer())
            const chunk = await request(
                family,
                'uploadChunk',
                {uploadId, offset, dataBase64},
                fileChunk,
                isCurrent,
            )
            if (chunk.receivedBytes !== end)
                throw new Error('Сервер не подтвердил загрузку части файла')
        }
        const source =
            family === 'STD3300'
                ? await request(family, 'finish', {uploadId}, std3300FileSource, isCurrent)
                : await request(family, 'finish', {uploadId}, fileSource, isCurrent)
        if (source.hubUid !== uploadId) throw new Error('Сервер вернул другой набор измерений')
        return source
    } finally {
        void request(family, 'release', {uploadId}, z.unknown()).catch(() => undefined)
    }
}
