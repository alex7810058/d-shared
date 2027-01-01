import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

const selectionSchema = z.object({
    uid: positiveIdSchema,
    measureRouteId: positiveIdSchema,
})
const taskSchema = z.object({selections: z.array(selectionSchema).min(1)})
const uploadTargetSchema = z.object({
    hubUid: z.string().min(1),
    routeName: z.string().trim().min(1).optional(),
    sensitivity: z.number().min(0).max(1000).optional(),
})
const uploadSchema = z.union([
    taskSchema.extend(uploadTargetSchema.shape),
    selectionSchema.extend(uploadTargetSchema.shape),
])
const reportSchema = z.object({
    isSuccess: z.boolean(),
    deviceType: z.literal('STD510'),
    blockReasons: z.array(z.string()),
    deviceReport: z.unknown(),
})
const preparedSchema = z.object({
    success: z.literal(true),
    routeName: z.string().min(1),
    pointCount: z.int().positive(),
    planSha256: z.string().regex(/^[\da-f]{64}$/i),
    deviceWritePerformed: z.literal(false),
    sensitivitySupported: z.boolean().optional(),
    sensitivity: z.number().optional(),
})
const preparedSourceSchema = z.union([
    taskSchema.extend(preparedSchema.shape),
    selectionSchema.extend(preparedSchema.shape),
])
const executionSchema = z.object({
    success: z.boolean().optional(),
    nativeSlot: z.int().min(0).max(6).nullish(),
    deviceWritePerformed: z.boolean().optional(),
    writeMayHaveOccurred: z.boolean().optional(),
    allCommandsAcknowledged: z.boolean().optional(),
    catalogueVerified: z.boolean().optional(),
    pointCommandsAcknowledged: z.int().nonnegative().optional(),
    expectedPointCount: z.int().positive().optional(),
    failure: z.string().nullish(),
})
const inventorySchema = z.object({
    success: z.literal(true),
    routes: z.array(
        z.object({
            slot: z.int().min(0).max(6),
            used: z.boolean(),
            name: z.string(),
            measuredPoints: z.int().nonnegative(),
        }),
    ),
})

const timeout = {timeoutMs: config.dataImport.operatorTimeoutMs}
export type Std510RouteSelection = z.infer<typeof selectionSchema>
type UploadInput = z.infer<typeof uploadSchema>

function matchesSource(input: UploadInput, plan: z.infer<typeof preparedSourceSchema>) {
    if ('selections' in input) {
        if (!('selections' in plan) || input.selections.length !== plan.selections.length)
            return false
        const confirmed = plan.selections
        return input.selections.every(
            ({uid, measureRouteId}, index) =>
                uid === confirmed[index]?.uid &&
                measureRouteId === confirmed[index]?.measureRouteId,
        )
    }
    return (
        !('selections' in plan) &&
        input.uid === plan.uid &&
        input.measureRouteId === plan.measureRouteId
    )
}
export type Std510PreparedRoute = Pick<
    z.infer<typeof preparedSchema>,
    'planSha256' | 'pointCount' | 'routeName'
> & {input: UploadInput}

/** Готовит запись задания, подтверждает её по ответу прибора и читает каталог слотов. */
export const std510RouteExchange = {
    async prepare(input: UploadInput): Promise<Std510PreparedRoute> {
        const selection = parseSchema(uploadSchema, input)
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.std510ModelRouteUploadPrepareRequest,
                data: selection,
            },
            (data) => {
                const report = parseSchema(reportSchema, data)
                if (!report.isSuccess || report.blockReasons.length)
                    throw new Error(
                        report.blockReasons.join(', ') || 'Сервер не подготовил маршрут',
                    )
                const plan = parseSchema(preparedSourceSchema, report.deviceReport)
                if (
                    selection.sensitivity !== undefined &&
                    (plan.sensitivitySupported !== true ||
                        plan.sensitivity === undefined ||
                        Math.fround(plan.sensitivity) !== Math.fround(selection.sensitivity))
                )
                    throw new Error('Сервер не подтвердил чувствительность')
                if (!matchesSource(selection, plan))
                    throw new Error('Сервер подготовил другой состав задания')
                if (selection.routeName !== undefined && selection.routeName !== plan.routeName)
                    throw new Error('Сервер подготовил задание с другим названием')
                return {
                    input: selection,
                    routeName: plan.routeName,
                    pointCount: plan.pointCount,
                    planSha256: plan.planSha256,
                }
            },
            timeout,
        )
    },
    async execute(prepared: Std510PreparedRoute, isCurrent: () => boolean) {
        const selection = parseSchema(uploadSchema, prepared.input)
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.std510ModelRouteUploadExecuteRequest,
                data: {...selection, apply: true, expectedPlanSha256: prepared.planSha256},
            },
            (data) => {
                const report = parseSchema(reportSchema, data)
                const device = parseSchema(executionSchema.nullish(), report.deviceReport)
                const reasons = [
                    ...report.blockReasons,
                    ...(device?.failure ? [device.failure] : []),
                ]
                if (
                    report.isSuccess &&
                    !reasons.length &&
                    device?.success === true &&
                    device.deviceWritePerformed === true &&
                    device.nativeSlot != null &&
                    device.allCommandsAcknowledged === true &&
                    device.catalogueVerified === true &&
                    device.pointCommandsAcknowledged === prepared.pointCount &&
                    device.expectedPointCount === prepared.pointCount
                )
                    return {
                        state: 'ready' as const,
                        slot: device.nativeSlot,
                        pointCount: prepared.pointCount,
                    }
                return {
                    state:
                        device?.deviceWritePerformed === false &&
                        device.writeMayHaveOccurred === false
                            ? ('error' as const)
                            : ('uncertain' as const),
                    reasons,
                    acknowledged: device?.pointCommandsAcknowledged,
                    expected: device?.expectedPointCount,
                }
            },
            {...timeout, isCurrent},
        )
    },
    async inventory(hubUid: string) {
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.portableDeviceAcquisitionRequest,
                data: {
                    hubUid,
                    deviceType: 'STD510',
                    persist: false,
                    deviceRequest: {mode: 'route-inventory-readonly-v1'},
                },
            },
            (data) => {
                const report = parseSchema(reportSchema, data)
                if (!report.isSuccess || report.blockReasons.length)
                    throw new Error(
                        report.blockReasons.join(', ') || 'Сервер не вернул каталог прибора',
                    )
                return parseSchema(inventorySchema, report.deviceReport).routes.filter(
                    (route) => route.used,
                )
            },
            timeout,
        )
    },
}
