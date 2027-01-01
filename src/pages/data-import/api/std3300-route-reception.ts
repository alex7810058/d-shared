import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'

import type {Std3300ReceptionTarget} from '../model/types'
import {requirePositiveId} from '../utils/utils'
import {parseStd3300ReceptionReport} from './parsers'

/** Считывает и сохраняет измерения СТД-3300 по привязке выбранного маршрута ДИЭС. */
export async function acquireStd3300Route({uid, routeId, deviceKey}: Std3300ReceptionTarget) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.portableDeviceRouteAcquisitionRequest,
            data: {
                uid: requirePositiveId(uid),
                measureRouteId: requirePositiveId(routeId),
                expectedDeviceType: 'STD3300',
                expectedDeviceKey: deviceKey,
                persist: true,
            },
        },
        (data) => parseStd3300ReceptionReport(data, {uid, routeId, deviceKey}),
        {timeoutMs: config.dataImport.acquisitionTimeoutMs},
    )
}
