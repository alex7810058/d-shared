import {readRouteTypes} from '@/entities/route'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {RoutesRepository} from '../model/types'
import {parseCapabilities, parseChannels, parseRoutes, parseRouteTypes} from './parsers'
import {saveRoute} from './route-save'
import {routeIdSchema} from './schemas'

function getRoutes(uid: number, isCurrent?: () => boolean) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getMeasureRoutes,
            data: {uid: parseSchema(routeIdSchema, uid), routeContractVersion: 5},
        },
        (data) => parseRoutes(data, uid),
        {isCurrent},
    )
}

export const routesRepository: RoutesRepository = {
    getRoutes,
    getDiagnostics: readDiagnosticRoutes,
    getTypes: () => readRouteTypes(parseRouteTypes),
    getChannels: (uid) =>
        diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.getUnits,
                data: {uids: [parseSchema(routeIdSchema, uid)]},
            },
            (data) => parseChannels(data, uid),
        ),
    getCapabilities: () =>
        diezApi.request(
            {iface: apiIfaces.hub, method: apiMethods.getStd500FrontendCapabilities, data: {}},
            parseCapabilities,
        ),
    save: (base, draft, capabilities, isCurrentSession) =>
        saveRoute(base, draft, capabilities, getRoutes, isCurrentSession),
}

/** Читает расчётные маршруты агрегата, при необходимости по заданным ID. */
export function readDiagnosticRoutes(uid: number, ids?: number[], isCurrent?: () => boolean) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosticRoutes,
            data: {
                uid: parseSchema(routeIdSchema, uid),
                routeContractVersion: 5,
                ...(ids && {ids}),
            },
        },
        (data) => parseRoutes(data, uid, true),
        {isCurrent},
    )
}
