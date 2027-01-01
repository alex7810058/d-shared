import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {parseRoutes} from '../../../api/parsers'
import {normalizeRouteFunctionDisplayName} from '../../../model/route-function-display-name'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {unwrap} from '../../../utils/utils'

/** Читает текущее состояние маршрута для сверки или восстановления после конфликта имени. */
export async function readStd3300NativeNameRoute(
    route: MeasureRoute,
    isCurrent?: () => boolean,
): Promise<MeasureRoute> {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.getMeasureRoutes,
            data: {uid: route.uid, ids: [route.id], routeContractVersion: 5},
        },
        (data) => {
            const routes = parseRoutes(data, route.uid)
            const [current] = routes
            if (routes.length !== 1 || current?.id !== route.id)
                throw new Error('Не удалось получить маршрут СТД-3300.')
            return current
        },
        {isCurrent},
    )
}

/** Отправляет правку имени с проверкой предыдущего значения и типа измерения. */
export async function saveStd3300NativeName(
    route: MeasureRoute,
    item: RouteItem,
    name: string | null,
    isCurrent?: () => boolean,
): Promise<void> {
    const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
    const {inputKind} = body
    if (inputKind !== 'Signal' && inputKind !== 'Scalar')
        throw new Error('Тип функции СТД-3300 не поддерживает изменение имени.')
    const displayName = normalizeRouteFunctionDisplayName(name)
    const expectedDisplayName = normalizeRouteFunctionDisplayName(body.displayName)
    await diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.saveStd3300FunctionDisplayName,
            data: {
                uid: route.uid,
                measureRouteId: route.id,
                itemId: item.id,
                inputKind,
                displayName,
                expectedDisplayName,
            },
        },
        (data) =>
            parseSchema(
                z.object({
                    success: z.literal(true),
                    uid: z.literal(route.uid),
                    measureRouteId: z.literal(route.id),
                    itemId: z.literal(item.id),
                    displayName: z.literal(displayName),
                }),
                data,
            ),
        {isCurrent},
    )
}
