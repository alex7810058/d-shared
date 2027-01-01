import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'

import type {parameterSaveDetails} from '../model/diagnostic-parameter-save'
import {detailRecord} from '../utils/utils'

type SaveRequest = {
    itemId: number | null
    expectedCiid: string | null
    expectedDetails?: unknown
    details: ReturnType<typeof parameterSaveDetails>
}

export const diagnosticParameterRepository = {
    capabilities: () =>
        diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.getDiagnosticUserReferenceParameterCapabilities,
                data: {},
            },
            (response) => {
                const result = detailRecord(response)
                if (result.contractVersion !== 1 || result.userCiidPrefix !== 'user-dp:')
                    throw new Error('API вернул неизвестный контракт записи параметров')
                return {
                    create: result.createSupported === true,
                    update: result.updateSupported === true,
                    prefix: result.userCiidPrefix,
                    catalogEdit: result.catalogParameterEditSupported === true,
                }
            },
        ),
    save: (request: SaveRequest) =>
        diezApi.request(
            {
                iface: apiIfaces.hub,
                method:
                    request.expectedDetails === undefined
                        ? apiMethods.putDiagnosticUserReferenceParameter
                        : apiMethods.editDiagnosticReferenceParameter,
                data: {contractVersion: 1, ...request},
            },
            (response) => {
                const result = detailRecord(response)
                const id = result.itemId
                const create = request.itemId === null
                if (
                    result.contractVersion !== 1 ||
                    result.readbackExact !== true ||
                    result.created !== create ||
                    result.updated !== !create ||
                    typeof id !== 'number' ||
                    !Number.isSafeInteger(id) ||
                    id <= 0 ||
                    (!create && (id !== request.itemId || result.ciid !== request.expectedCiid))
                )
                    throw new Error('API не подтвердил сохранение диагностического параметра')
                return {id, refreshFailed: result.refreshPublished === false}
            },
            {timeoutMs: config.diezApi.requestTimeoutMs},
        ),
}
