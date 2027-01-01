import {readRouteTypes} from '@/entities/route'
import {getRegisteredAnalyzers} from '@/features/active-analyzer'
import {apiIfaces, apiMethods, deviceExchangeMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

import type {DataImportRepository, SupportedFamily} from '../model/types'
import {requirePositiveId} from '../utils/utils'
import {
    parseBindings,
    parseCapabilities,
    parseReceptionReport,
    parseRoutes,
    parseImportRouteTypes,
} from './parsers'
import {importTextSchema} from './schemas'

function methodFor(family: SupportedFamily) {
    const method = deviceExchangeMethods[family]
    if (!method) throw new Error('Для этой модели приём пока недоступен')
    return method
}

export const dataImportRepository: DataImportRepository = {
    getRouteTypes: () => readRouteTypes(parseImportRouteTypes),
    getDevices: getRegisteredAnalyzers,
    getRoutes: async (uid, targetDeviceTypeCode) =>
        diezApi.request(
            {
                iface: targetDeviceTypeCode === undefined ? apiIfaces.diaes : apiIfaces.hub,
                method: apiMethods.getMeasureRoutes,
                data: {
                    uid: requirePositiveId(uid),
                    routeContractVersion: 5,
                    ...(targetDeviceTypeCode === undefined ? {} : {targetDeviceTypeCode}),
                },
            },
            (data) =>
                parseRoutes(
                    data,
                    uid,
                    targetDeviceTypeCode === 22 ? 'Маршрут без названия' : undefined,
                ),
        ),
    getCapabilities: async (family) =>
        diezApi.request(
            {iface: apiIfaces.hub, method: methodFor(family).capabilities, data: {}},
            (data) => parseCapabilities(data, family),
        ),
    getBindings: async (family, deviceKey, uid) =>
        diezApi.request(
            {
                iface: apiIfaces.hub,
                method: methodFor(family).bindings,
                data: {
                    deviceKey: parseSchema(importTextSchema, deviceKey),
                    uid: requirePositiveId(uid),
                },
            },
            (data) => parseBindings(data, deviceKey, uid),
        ),
    acquire: async ({family, deviceKey, uid, routeId}) =>
        diezApi.request(
            {
                iface: apiIfaces.hub,
                method: methodFor(family).acquire,
                data: {
                    deviceKey: parseSchema(importTextSchema, deviceKey),
                    uid: requirePositiveId(uid),
                    measureRouteId: requirePositiveId(routeId),
                    persist: false,
                },
            },
            (data) => parseReceptionReport(data, {family, deviceKey, uid, routeId}),
            {timeoutMs: config.dataImport.acquisitionTimeoutMs},
        ),
}
