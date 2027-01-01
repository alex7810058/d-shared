import {z} from 'zod'

import {apiIfaces, deviceExchangeMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

import type {
    ExchangeTarget,
    PreparedRouteUpload,
    RouteUploadInput,
    RouteTaskInput,
    RouteTaskPreview,
} from '../model/route-exchange'
import {
    parsePreparedUpload,
    parseStd3300UploadArm,
    parseUploadResult,
} from './route-exchange-parsers'
import {
    exchangeTargetSchema,
    preparedUploadSchema,
    uploadInputSchema,
    routeTaskInputSchema,
} from './route-exchange-schemas'
import {parseRouteInventory} from './route-inventory-parser'

export const routeExchangeRepository = {
    async getCapabilities(family: ExchangeTarget['family']) {
        return diezApi.request(
            {iface: apiIfaces.hub, method: deviceExchangeMethods[family].capabilities, data: {}},
            (data) =>
                parseSchema(
                    z.object({
                        frontendApiContractVersion: z.literal(family === 'STD500' ? 1 : 2),
                        routeTaskCompositionSupported: z.boolean().optional().default(false),
                        routeTaskChannelModeSupported: z.boolean().optional().default(false),
                        modelOnlyWorkflowSupported: z.boolean().optional().default(false),
                        productionUploadPrepareExecuteSupported: z
                            .boolean()
                            .optional()
                            .default(false),
                        routeInventorySupported: z.boolean().optional().default(false),
                        normalRouteDeletePrepareExecuteSupported: z
                            .boolean()
                            .optional()
                            .default(false),
                        stagedReceptionSupported: z.boolean().optional().default(false),
                        interactiveReceptionSupported: z.boolean().optional().default(false),
                        receptionPacketSupported: z.boolean().optional().default(false),
                        receptionArchiveReplacementSupported: z.boolean().optional().default(false),
                    }),
                    data,
                ),
        )
    },
    async preview(input: RouteTaskInput): Promise<RouteTaskPreview> {
        const task = parseSchema(routeTaskInputSchema, input)
        return diezApi.request(
            {iface: apiIfaces.hub, method: deviceExchangeMethods.STD500.preview, data: task},
            (data) =>
                parseSchema(
                    z.object({
                        selectedRouteCount: z.literal(task.selections.length),
                        physicalPointCount: z.int().nonnegative(),
                    }),
                    data,
                ),
        )
    },
    async prepare(input: RouteUploadInput) {
        const target = parseSchema(uploadInputSchema, input)
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: deviceExchangeMethods[target.family].uploadPrepare,
                data:
                    'savedRouteName' in target
                        ? {
                              deviceKey: target.deviceKey,
                              uid: target.uid,
                              measureRouteId: target.measureRouteId,
                          }
                        : {
                              deviceKey: target.deviceKey,
                              routeName: target.routeName,
                              selections: target.selections,
                              ...('usedChannels' in target && target.usedChannels !== undefined
                                  ? {usedChannels: target.usedChannels}
                                  : {}),
                          },
            },
            (data) => parsePreparedUpload(data, target),
            {timeoutMs: config.dataImport.operatorTimeoutMs},
        )
    },
    async execute(prepared: PreparedRouteUpload, isCurrent?: () => boolean) {
        const target = parseSchema(preparedUploadSchema, prepared)
        if (target.family === 'STD500')
            return diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: deviceExchangeMethods.STD500.uploadExecute,
                    data: {
                        deviceKey: target.deviceKey,
                        armToken: target.armToken,
                        expectedArmSha256: target.semanticSha256,
                        confirmation: 'WRITE_PREPARED_STD500_PRODUCTION_ROUTE',
                    },
                },
                (data) => parseUploadResult(data, target),
                {timeoutMs: config.dataImport.operatorTimeoutMs},
            )
        const arm = parseStd3300UploadArm(target.arm, target)
        if (arm.semanticSha256 !== target.semanticSha256)
            throw new Error('Подготовка не соответствует заданию')
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: deviceExchangeMethods.STD3300.uploadExecute,
                data: {
                    deviceKey: target.deviceKey,
                    arm: target.arm,
                    expectedArmSha256: target.semanticSha256,
                    confirmation: 'WRITE_PREPARED_STD3300_PRODUCTION_ROUTE',
                },
            },
            (data) => parseUploadResult(data, target),
            {timeoutMs: config.dataImport.operatorTimeoutMs, isCurrent},
        )
    },
    async readInventory(input: ExchangeTarget) {
        const target = parseSchema(exchangeTargetSchema, input)
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: deviceExchangeMethods[target.family].inventory,
                data: {deviceKey: target.deviceKey},
            },
            (data) => parseRouteInventory(data, target),
            {timeoutMs: config.dataImport.operatorTimeoutMs},
        )
    },
}
