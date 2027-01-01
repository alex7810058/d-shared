import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

const sha = z.string().regex(/^[a-f0-9]{64}$/i)
const slot = z.int().min(0).max(6)
const routeSchema = z.object({
    slot,
    used: z.boolean(),
    name: z.string(),
    measuredPoints: z.int().nonnegative(),
    routeIdentitySha256: sha,
})
const reportSchema = z.object({
    isSuccess: z.boolean(),
    deviceType: z.literal('STD510'),
    blockReasons: z.array(z.string()),
    deviceReport: z.unknown(),
})
const inventorySchema = z.object({
    success: z.literal(true),
    routes: z.array(routeSchema),
    unroutedPointCount: z.int().nonnegative(),
    unroutedIdentitySha256: sha,
    model: z.string().optional(),
    serialNumber: z.int().optional(),
    programVersion: z.string().optional(),
})
const snapshotSchema = z.looseObject({
    success: z.literal(true),
    readOnly: z.literal(true),
    persistencePerformed: z.literal(false),
    snapshotSha256: sha,
    includeSignal: z.boolean(),
})
const pageSchema = z.object({
    snapshotSha256: sha,
    fileName: z.string().regex(/^[^\\/:*?"<>|]+\.std$/i),
    byteCount: z.int().positive(),
    pageCount: z.int().positive(),
    pageIndex: z.int().nonnegative(),
    contentBase64: z.base64(),
    contentSha256: sha,
})
type SelectedRoute = {slot: number; routeIdentitySha256: string}

function request(hubUid: string, deviceRequest: object) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.portableDeviceAcquisitionRequest,
            data: {deviceType: 'STD510', hubUid, persist: false, deviceRequest},
        },
        (data) => {
            const report = parseSchema(reportSchema, data)
            if (!report.isSuccess || report.blockReasons.length)
                throw new Error(
                    report.blockReasons.join('; ') || 'Операция с прибором не подтверждена',
                )
            return report.deviceReport
        },
        {timeoutMs: config.dataImport.operatorTimeoutMs},
    )
}

/** Читает каталог СТД-510 и выбранные измерения без изменения прибора и базы. */
export const std510PhysicalReception = {
    async inventory(hubUid: string) {
        const result = parseSchema(
            inventorySchema,
            await request(hubUid, {mode: 'route-inventory-readonly-v1'}),
        )
        const {success: _success, routes, ...inventory} = result
        return {
            ...inventory,
            routes: routes.filter((route) => route.used).map(({used: _used, ...route}) => route),
        }
    },
    async capture(
        hubUid: string,
        routes: SelectedRoute[],
        unroutedIdentitySha256: string | null,
        includeSignal: boolean,
    ) {
        const selectedRoutes = routes.map((route) => ({
            nativeRouteNumber: slot.parse(route.slot),
            expectedRouteIdentitySha256: sha.parse(route.routeIdentitySha256),
        }))
        if (!selectedRoutes.length && unroutedIdentitySha256 === null)
            throw new Error('Выберите данные для приёма')
        const result = parseSchema(
            snapshotSchema,
            await request(hubUid, {
                mode: 'physical-measurement-snapshot-readonly-v1',
                selectedRoutes,
                includeUnrouted: unroutedIdentitySha256 !== null,
                ...(unroutedIdentitySha256 === null
                    ? {}
                    : {expectedUnroutedIdentitySha256: sha.parse(unroutedIdentitySha256)}),
                includeSignal,
            }),
        )
        if (result.includeSignal !== includeSignal)
            throw new Error('Ответ не соответствует настройкам приёма')
        return result
    },
    async exportFile(hubUid: string, snapshotSha256: string) {
        const snapshot = sha.parse(snapshotSha256)
        const load = async (pageIndex: number) =>
            parseSchema(
                pageSchema,
                await request(hubUid, {
                    mode: 'physical-measurement-std-page-v1',
                    snapshotSha256: snapshot,
                    pageIndex,
                }),
            )
        const first = await load(0)
        const pageSize = 65536
        if (first.pageCount !== Math.ceil(first.byteCount / pageSize))
            throw new Error('Некорректный размер файла СТД-510')
        const parts: ArrayBuffer[] = []
        for (let index = 0; index < first.pageCount; index++) {
            const page = index === 0 ? first : await load(index)
            const bytes = atob(page.contentBase64)
            if (
                page.snapshotSha256.toLowerCase() !== snapshot.toLowerCase() ||
                page.pageIndex !== index ||
                page.fileName !== first.fileName ||
                page.byteCount !== first.byteCount ||
                page.pageCount !== first.pageCount ||
                page.contentSha256.toLowerCase() !== first.contentSha256.toLowerCase() ||
                bytes.length !== Math.min(pageSize, first.byteCount - index * pageSize)
            )
                throw new Error('Не удалось собрать файл СТД-510')
            parts.push(Uint8Array.from(bytes, (byte) => byte.charCodeAt(0)).buffer)
        }
        const blob = new Blob(parts, {type: 'application/octet-stream'})
        if (globalThis.crypto?.subtle) {
            const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
            const hash = Array.from(new Uint8Array(digest), (byte) =>
                byte.toString(16).padStart(2, '0'),
            ).join('')
            if (hash !== first.contentSha256.toLowerCase())
                throw new Error('Контрольная сумма файла СТД-510 не совпала')
        }
        return {blob, fileName: first.fileName}
    },
}
