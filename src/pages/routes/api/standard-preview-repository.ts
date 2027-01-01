import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {Std500RouteKind} from '../model/editor-mutation'
import type {MeasureRoute} from '../model/types'
import {parseFulcrumNumbers} from '../utils/standard-preview'
import {routeIdSchema} from './schemas'
import {parseStandardPreview} from './standard-preview-parser'

export const standardPreviewRepository = {
    async generate(
        route: MeasureRoute,
        routeKind: Std500RouteKind = 'MAIN',
        confirmedFulcrumNumbers?: number[],
    ): Promise<MeasureRoute & {warnings: string[]}> {
        parseSchema(routeIdSchema, route.uid)
        parseSchema(routeIdSchema, route.routeTypeId)
        const fulcrumNumbers =
            confirmedFulcrumNumbers ?? (await standardPreviewRepository.getFulcrums(route.uid))
        const name = route.name.trim()
            ? route.name
            : await standardPreviewRepository.getAggregateName(route.uid)
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.std500RouteEditorMutationRequest,
                data: {
                    measureRoute: {
                        ...route.raw,
                        id: route.id,
                        uid: route.uid,
                        routeTypeId: route.routeTypeId,
                        name,
                        items: route.items.map((item) => ({
                            ...item.raw,
                            id: item.id,
                            tagAddr: item.tagAddr,
                            enabled: item.enabled,
                            sortOrder: item.sortOrder,
                            measurementConfig: item.measurementConfig,
                        })),
                    },
                    mutation: {
                        action: 'replace-standard-route',
                        routeKind,
                        fulcrumNumbers,
                    },
                },
            },
            (data) => parseStandardPreview(data, route),
        )
    },
    getAggregateName(uid: number): Promise<string> {
        const id = parseSchema(routeIdSchema, uid)
        return diezApi.request(
            {iface: apiIfaces.unit, method: apiMethods.getList, where: `id = ${id}`},
            (data) => {
                const rows = parseSchema(
                    z.array(
                        z.object({
                            id: z.number(),
                            unitid: z.string().trim().min(1),
                            name: z.string().trim().min(1),
                        }),
                    ),
                    data,
                )
                const matches = rows.filter((row) => row.id === id)
                if (matches.length !== 1) throw new Error('Не удалось определить название агрегата')
                return `${matches[0]!.unitid} -${matches[0]!.name}`
            },
        )
    },
    getFulcrums(uid: number): Promise<number[]> {
        const id = parseSchema(routeIdSchema, uid)
        return diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.getList,
                where: `id = ${id}`,
            },
            (data) => parseFulcrumNumbers(data, id),
        )
    },
}
