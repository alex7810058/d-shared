import {sha256} from '@noble/hashes/sha256'
import {bytesToHex} from '@noble/hashes/utils'
import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

import {falconRouteNameSchema} from '../model/falcon-route-name'
import {falconTaskItemsSchema, type FalconTaskItem} from './falcon-task'

const token = z.string().regex(/^[a-f0-9]{32}$/)
const identity = z.object({
    deviceType: z.literal('Falcon'),
    hubUid: z.string().min(1),
    exportToken: token,
})
const ticketSchema = identity.extend({
    status: z.literal('EXPORTED'),
    measureRouteId: positiveIdSchema.optional(),
    fileName: z
        .string()
        .regex(/^[^/\\:]+\.zld$/i)
        .refine((value) => Array.from(value).every((char) => char.charCodeAt(0) >= 32)),
    byteCount: z.int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
    chunkSize: z.literal(128 * 1024),
})
const chunkSchema = identity.extend({
    offset: z.int().nonnegative(),
    byteCount: z.int().positive(),
    dataBase64: z.string().min(1),
    complete: z.boolean(),
})
const inputSchema = z
    .object({
        routeName: falconRouteNameSchema,
        hubUid: z.string().trim().min(1).optional(),
    })
    .and(
        z.union([
            z.object({measureRouteId: positiveIdSchema}),
            z.object({items: falconTaskItemsSchema}),
        ]),
    )

function current(check: () => boolean) {
    if (!check()) throw new Error('Выгрузка маршрута Falcon отменена')
}

/** Выгружает сохранённый маршрут Falcon в проверенный архив .zld. */
export async function exportFalconRoute(
    input: ({measureRouteId: number} | {items: FalconTaskItem[]}) & {
        routeName: string
        hubUid?: string
    },
    isCurrent: () => boolean,
): Promise<{fileName: string; blob: Blob}> {
    const args = parseSchema(inputSchema, input)
    const matchesHub = (hubUid: string) =>
        !args.hubUid || hubUid.toLowerCase() === args.hubUid.toLowerCase()
    current(isCurrent)
    const raw = await diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.falconModelRouteExportRequest,
            data: {
                ...('items' in args ? {items: args.items} : {measureRouteId: args.measureRouteId}),
                settings: {routeName: args.routeName},
                ...(args.hubUid ? {hubUid: args.hubUid} : {}),
            },
        },
        (data) => data,
        {timeoutMs: config.dataImport.operatorTimeoutMs, isCurrent},
    )
    const releaseIdentity = identity.pick({hubUid: true, exportToken: true}).safeParse(raw)
    try {
        const ticket = parseSchema(ticketSchema, raw)
        current(isCurrent)
        if (
            ('measureRouteId' in args && ticket.measureRouteId !== args.measureRouteId) ||
            !matchesHub(ticket.hubUid)
        )
            throw new Error('Hub вернул файл другого маршрута Falcon')
        const chunks: BlobPart[] = []
        const digest = sha256.create()
        let total = 0
        for (let offset = 0; offset < ticket.byteCount; offset += ticket.chunkSize) {
            current(isCurrent)
            const part = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.falconModelArchiveChunkRequest,
                    data: {hubUid: ticket.hubUid, exportToken: ticket.exportToken, offset},
                },
                (data) => parseSchema(chunkSchema, data),
                {timeoutMs: config.dataImport.operatorTimeoutMs, isCurrent},
            )
            current(isCurrent)
            const bytes = Uint8Array.from(atob(part.dataBase64), (char) => char.charCodeAt(0))
            const count = Math.min(ticket.chunkSize, ticket.byteCount - offset)
            if (
                part.hubUid !== ticket.hubUid ||
                part.exportToken !== ticket.exportToken ||
                part.offset !== offset ||
                part.byteCount !== count ||
                bytes.length !== count ||
                part.complete !== (offset + count === ticket.byteCount)
            )
                throw new Error('Hub вернул некорректный блок файла Falcon')
            total += bytes.length
            digest.update(bytes)
            chunks.push(bytes)
        }
        if (
            total !== ticket.byteCount ||
            bytesToHex(digest.digest()) !== ticket.sha256.toLowerCase()
        )
            throw new Error('Контрольная сумма файла Falcon не совпала')
        current(isCurrent)
        return {
            fileName: ticket.fileName,
            blob: new Blob(chunks, {type: 'application/octet-stream'}),
        }
    } finally {
        if (releaseIdentity.success && matchesHub(releaseIdentity.data.hubUid)) {
            const {hubUid, exportToken} = releaseIdentity.data
            // Скачивание готового файла не зависит от очистки на Hub.
            void diezApi
                .request(
                    {
                        iface: apiIfaces.hub,
                        method: apiMethods.falconModelArchiveReleaseRequest,
                        data: {hubUid, exportToken},
                    },
                    (data) => {
                        const result = parseSchema(
                            identity.extend({status: z.literal('RELEASED')}),
                            data,
                        )
                        if (result.hubUid !== hubUid || result.exportToken !== exportToken)
                            throw new Error('Hub не подтвердил освобождение файла Falcon')
                    },
                    {timeoutMs: config.dataImport.operatorTimeoutMs},
                )
                .catch(() => undefined)
        }
    }
}
