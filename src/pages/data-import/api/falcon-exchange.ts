import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

import {falconRouteNameSchema} from '../model/falcon-route-name'
import {falconTaskItemsSchema, type FalconTaskItem} from './falcon-task'

const text = z.string().min(1)
const count = z.int().nonnegative()
const routeLocation = text.refine((value) => {
    const segments = value.split(/[\\/]/)
    return (
        !value.includes(':') &&
        !value.includes('\0') &&
        segments.every((part) => part && part !== '.' && part !== '..')
    )
})
const target = z.object({hubUid: text, collectPath: text})
const device = target.extend({deviceType: z.literal('Falcon')})
const discovery = device
    .extend({
        collectPath: text.nullable(),
        candidatePaths: z.array(text),
        connectionStatus: z.enum([
            'COLLECT_AVAILABLE',
            'COLLECT_NOT_FOUND',
            'MULTIPLE_COLLECT_PATHS',
        ]),
    })
    .refine(({candidatePaths, collectPath, connectionStatus}) => {
        if (connectionStatus === 'COLLECT_AVAILABLE')
            return candidatePaths.length === 1 && collectPath === candidatePaths[0]
        return (
            collectPath === null &&
            (connectionStatus === 'COLLECT_NOT_FOUND'
                ? candidatePaths.length === 0
                : candidatePaths.length > 1 &&
                  new Set(candidatePaths).size === candidatePaths.length)
        )
    })
const nativeRoute = z.object({
    routeLocation,
    routeName: text,
    dateDisplay: z.string().nullish(),
    numberEquipments: count.nullish(),
    percentageCompletion: z.number().nullish(),
})
const listing = device
    .extend({
        status: z.enum(['OK', 'NO_DATA']),
        routes: z.array(nativeRoute),
    })
    .refine(
        ({status, routes}) =>
            (status === 'NO_DATA') === (routes.length === 0) &&
            new Set(routes.map((entry) => entry.routeLocation)).size === routes.length,
    )
const written = device.extend({
    status: z.literal('WRITTEN'),
    measureRouteId: positiveIdSchema,
    routeLocation,
})
const writtenTask = device.extend({status: z.literal('WRITTEN'), routeLocation})
const deleted = device.extend({status: z.literal('DELETED'), routeLocation})
export type FalconTarget = z.infer<typeof target>
export type FalconCatalogRoute = z.infer<typeof nativeRoute>

function matchTarget<T extends FalconTarget>(report: T, expected: FalconTarget) {
    if (report.hubUid !== expected.hubUid || report.collectPath !== expected.collectPath)
        throw new Error('Ответ Falcon относится к другому каталогу')
    return report
}

function request<T>(
    method: string,
    data: Record<string, unknown>,
    schema: z.ZodType<T>,
    isCurrent?: () => boolean,
    timeoutMs: number = config.dataImport.operatorTimeoutMs,
) {
    return diezApi.request(
        {iface: apiIfaces.hub, method, data},
        (value) => parseSchema(schema, value),
        {timeoutMs, isCurrent},
    )
}

/** Выполняет файловые операции Falcon через Hub и проверяет принадлежность ответа запросу. */
export const falconExchange = {
    discover(hubUid?: string) {
        return request(
            apiMethods.falconCollectDiscoveryRequest,
            hubUid ? {hubUid} : {},
            discovery,
            undefined,
            config.dataImport.acquisitionTimeoutMs,
        )
    },
    async select(input: FalconTarget) {
        const data = parseSchema(target, input)
        return matchTarget(await request(apiMethods.falconCollectSelectRequest, data, device), data)
    },
    async list(input: FalconTarget) {
        const data = parseSchema(target, input)
        return matchTarget(
            await request(apiMethods.falconModelRouteListRequest, data, listing),
            data,
        )
    },
    async deleteRoute(input: FalconTarget, location: string, isCurrent: () => boolean) {
        const data = {
            ...parseSchema(target, input),
            routeLocation: parseSchema(
                routeLocation,
                location,
                'Некорректный путь маршрута Falcon',
            ),
        }
        const result = matchTarget(
            await request(apiMethods.falconModelRouteDeleteRequest, data, deleted, isCurrent),
            data,
        )
        if (result.routeLocation !== data.routeLocation) throw new Error('Удалён другой маршрут')
        return result
    },
    async write(
        input: FalconTarget,
        measureRouteId: number,
        routeName: string,
        isCurrent: () => boolean,
    ) {
        const data = {
            ...parseSchema(target, input),
            measureRouteId: positiveIdSchema.parse(measureRouteId),
            settings: {routeName: parseSchema(falconRouteNameSchema, routeName)},
        }
        const result = matchTarget(
            await request(apiMethods.falconModelRouteWriteRequest, data, written, isCurrent),
            data,
        )
        if (result.measureRouteId !== data.measureRouteId) throw new Error('Записан другой маршрут')
        return result
    },
    async writeTask(
        input: FalconTarget,
        items: FalconTaskItem[],
        routeName: string,
        isCurrent: () => boolean,
    ) {
        const data = {
            ...parseSchema(target, input),
            items: parseSchema(falconTaskItemsSchema, items),
            settings: {routeName: parseSchema(falconRouteNameSchema, routeName)},
        }
        return matchTarget(
            await request(apiMethods.falconModelRouteWriteRequest, data, writtenTask, isCurrent),
            data,
        )
    },
}
