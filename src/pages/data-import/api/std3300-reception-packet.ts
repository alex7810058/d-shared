import {sha256} from '@noble/hashes/sha256'
import {bytesToHex} from '@noble/hashes/utils'
import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

import {std3300ReceptionPreviewRefSchema} from './std3300-reception-preview'

const pageSize = 65_536
const timeout = {timeoutMs: config.dataImport.operatorTimeoutMs}
const indexSchema = z.int().nonnegative()

export const std3300ReceptionPacketSchema = z.object({
    batchId: z.uuid(),
    recordCount: z.int().positive(),
    partCount: z.int().min(1).max(103),
    expiresAt: z.iso.datetime({offset: true}),
    preview: z.array(std3300ReceptionPreviewRefSchema).optional(),
})
const filePageSchema = z.object({
    batchId: z.uuid(),
    partIndex: indexSchema,
    pageIndex: indexSchema,
    pageCount: z.int().positive(),
    byteCount: z.int().positive(),
    contentSha256: z.string().regex(/^[a-f0-9]{64}$/i),
    contentBase64: z.base64(),
    fileName: z.string().regex(/^[^\\/:*?"<>|]+\.std$/i),
})
const unpackSchema = z.object({
    batchId: z.uuid(),
    recordIndex: indexSchema.optional(),
    status: z.enum(['ready', 'conflict', 'unassigned', 'saved', 'existing', 'error']),
    target: z
        .object({uid: z.int().positive(), unitId: z.string(), pointNo: z.int(), direction: z.int()})
        .nullish(),
    reasons: z.array(z.string()),
    writePerformed: z.boolean(),
    replacement: z
        .object({
            scope: z.enum(['aggregate', 'record']),
            count: z.int().positive(),
            time: z.iso.datetime({offset: true}),
            fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
        })
        .optional(),
})
export type Std3300ReceptionPacket = z.infer<typeof std3300ReceptionPacketSchema>
export type Std3300UnpackReport = z.infer<typeof unpackSchema>
export type Std3300Replacement = NonNullable<Std3300UnpackReport['replacement']>
export type Std3300UnpackTarget = Pick<
    NonNullable<Std3300UnpackReport['target']>,
    'uid' | 'pointNo' | 'direction'
>

/** Запрашивает состояние записи или распаковывает выбранную часть принятого пакета. */
export function unpackStd3300Packet(
    input: {batchId: string} & (
        | {action: 'inspect'; recordIndex: number; target?: Std3300UnpackTarget}
        | {action: 'apply'; recordIndex?: number; target?: Std3300UnpackTarget}
        | {action: 'apply'; replaceArchive: true; recordIndex?: never; target?: never}
        | {
              action: 'inspectInteractive'
              recordIndex: number
              target?: Std3300UnpackTarget
              scope: Std3300Replacement['scope']
          }
        | {
              action: 'applyInteractive'
              recordIndex: number
              target?: Std3300UnpackTarget
              scope: Std3300Replacement['scope']
              expectedReplacement: string | null
          }
    ),
    recordCount?: number,
) {
    const applyAll = input.action === 'apply' && input.recordIndex === undefined
    return diezApi.request(
        {iface: apiIfaces.hub, method: apiMethods.std3300ReceptionUnpackRequest, data: input},
        (data) => {
            const report = parseSchema(unpackSchema, data)
            const validIndex = applyAll
                ? report.recordIndex === undefined ||
                  (report.status !== 'saved' &&
                      report.status !== 'existing' &&
                      recordCount !== undefined &&
                      report.recordIndex < recordCount)
                : report.recordIndex === input.recordIndex
            if (
                report.batchId !== input.batchId ||
                !validIndex ||
                ((input.action === 'inspect' || input.action === 'inspectInteractive') &&
                    report.writePerformed)
            )
                throw new Error('Ответ распаковки относится к другому пакету или записи.')
            return report
        },
        applyAll ? {timeoutMs: config.dataImport.std3300DeviceReceptionTimeoutMs} : timeout,
    )
}

async function downloadPart(batchId: string, partIndex: number, isCurrent: () => boolean) {
    const loadPage = (pageIndex: number) =>
        diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.std3300ReceptionExportPageRequest,
                data: {batchId, partIndex, pageIndex},
            },
            (data) => parseSchema(filePageSchema, data),
            {...timeout, isCurrent},
        )
    const first = await loadPage(0)
    if (first.pageCount !== Math.ceil(first.byteCount / pageSize))
        throw new Error('Некорректный размер части файла СТД-3300.')
    const bytes = new Uint8Array(first.byteCount)
    for (let index = 0; index < first.pageCount; index++) {
        const page = index === 0 ? first : await loadPage(index)
        const decoded = atob(page.contentBase64)
        const offset = index * pageSize
        if (
            page.batchId !== batchId ||
            page.partIndex !== partIndex ||
            page.pageIndex !== index ||
            page.fileName !== first.fileName ||
            page.byteCount !== first.byteCount ||
            page.pageCount !== first.pageCount ||
            page.contentSha256 !== first.contentSha256 ||
            decoded.length !== Math.min(pageSize, first.byteCount - offset)
        )
            throw new Error('Не удалось собрать файл СТД-3300.')
        for (let position = 0; position < decoded.length; position++)
            bytes[offset + position] = decoded.charCodeAt(position)
    }
    if (bytesToHex(sha256(bytes)) !== first.contentSha256.toLowerCase())
        throw new Error('Контрольная сумма файла СТД-3300 не совпала.')
    return {fileName: first.fileName, blob: new Blob([bytes])}
}

/** Склеивает последовательные блоки записей CAcousticData без заголовков между частями. */
export async function exportStd3300Packet(
    {batchId, partCount}: Std3300ReceptionPacket,
    isCurrent: () => boolean,
) {
    const parts: Blob[] = []
    let fileName: string | undefined
    for (let partIndex = 0; partIndex < partCount; partIndex++) {
        const part = await downloadPart(batchId, partIndex, isCurrent)
        fileName ??= part.fileName
        parts.push(part.blob)
    }
    if (!fileName) throw new Error('Получен пустой файл СТД-3300.')
    return {fileName, blob: new Blob(parts, {type: 'application/octet-stream'})}
}
