import {z} from 'zod'

import {apiIfaces, deviceExchangeMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

import type {DeviceInventoryRoute} from '../model/route-exchange'
import {canDeleteStd3300Route} from '../utils/utils'
import {parseExchangeReport} from './route-exchange-parsers'

const sha = z.string().regex(/^[a-f0-9]{64}$/i)
const armSchema = z
    .object({
        schemaVersion: z.literal(1),
        deviceId: z.string(),
        sourceRouteNumber: z.int().min(0).max(99),
        sourceRouteName: z.string(),
        pointCount: z.int().nonnegative(),
        measuredPointCount: z.int().nonnegative(),
        initialInventorySemanticSha256: sha,
        freshInventorySemanticSha256: sha,
        routeInfoSemanticSha256: sha,
        deletePayloadBase64: z.string().min(1),
        deletePayloadSha256: sha,
        safetyPolicySemanticSha256: sha,
        semanticSha256: sha,
    })
    .catchall(z.json())

const executionSchema = z.object({
    isSuccess: z.boolean(),
    sourceRouteNumber: z.int(),
    status: z.string(),
    deleteCommandAttempted: z.boolean(),
    postDeleteExact: z.boolean(),
    problems: z.array(z.string()),
})

/** Сверяет подготовленную команду с выбранным заданием и проверяет результат удаления. */
export const std3300RouteDelete = {
    async prepare(deviceKey: string, route: DeviceInventoryRoute, isCurrent: () => boolean) {
        if (!canDeleteStd3300Route(route)) throw new Error('Удаление этой записи недоступно')
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: deviceExchangeMethods.STD3300.deletePrepare,
                data: {deviceKey, sourceRouteNumber: route.number},
            },
            (data) => {
                const report = parseExchangeReport(data, {family: 'STD3300', deviceKey})
                const device = report.deviceReport
                if (!report.isSuccess || device?.isSuccess !== true || report.blockReasons.length)
                    throw new Error(
                        report.blockReasons.join(', ') || 'Не удалось подготовить удаление',
                    )
                const arm = parseSchema(armSchema, device.normalRouteDeletePreparedArm)
                if (
                    arm.deviceId !== deviceKey ||
                    arm.sourceRouteNumber !== route.number ||
                    arm.sourceRouteName.trim() !== route.name ||
                    arm.pointCount !== route.pointCount ||
                    arm.measuredPointCount !== route.measuredPointCount ||
                    arm.routeInfoSemanticSha256.toLowerCase() !==
                        route.routeInfoSemanticSha256?.toLowerCase() ||
                    arm.initialInventorySemanticSha256.toLowerCase() !==
                        arm.freshInventorySemanticSha256.toLowerCase()
                )
                    throw new Error('Подготовленные данные не совпадают с выбранным маршрутом')
                return arm
            },
            {timeoutMs: config.dataImport.operatorTimeoutMs, isCurrent},
        )
    },
    async execute(arm: z.infer<typeof armSchema>, isCurrent: () => boolean) {
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: deviceExchangeMethods.STD3300.deleteExecute,
                data: {
                    deviceKey: arm.deviceId,
                    arm,
                    expectedArmSha256: arm.semanticSha256,
                    confirmation: 'DELETE_PREPARED_NORMAL_ROUTE',
                },
            },
            (data) => {
                const report = parseExchangeReport(data, {
                    family: 'STD3300',
                    deviceKey: arm.deviceId,
                })
                const device = report.deviceReport
                const result = executionSchema.safeParse(device?.normalRouteDeleteExecution)
                const reasons = [
                    ...report.blockReasons,
                    ...(result.success ? result.data.problems : []),
                ]
                if (!result.success || result.data.sourceRouteNumber !== arm.sourceRouteNumber)
                    return {state: 'uncertain', reasons} as const
                const execution = result.data
                if (
                    (execution.status === 'Deleted' ||
                        execution.status === 'CommittedAfterUncertain') &&
                    report.isSuccess &&
                    device?.isSuccess === true &&
                    execution.isSuccess &&
                    execution.deleteCommandAttempted &&
                    execution.postDeleteExact &&
                    !reasons.length
                )
                    return {state: 'deleted', reasons} as const
                if (
                    !execution.isSuccess &&
                    !execution.postDeleteExact &&
                    ((execution.status === 'Blocked' && !execution.deleteCommandAttempted) ||
                        (['DeviceRejected', 'NotCommittedAfterUncertain'].includes(
                            execution.status,
                        ) &&
                            execution.deleteCommandAttempted))
                )
                    return {state: 'failed', reasons} as const
                return {state: 'uncertain', reasons} as const
            },
            {timeoutMs: config.dataImport.operatorTimeoutMs, isCurrent},
        )
    },
}
