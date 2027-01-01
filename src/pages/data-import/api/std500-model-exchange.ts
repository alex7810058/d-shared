import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

import type {RouteUploadResult} from '../model/route-exchange'

const selectionSchema = z.object({uid: positiveIdSchema, measureRouteId: positiveIdSchema})
const taskNameSchema = z.string().trim().min(1)
const uploadSelectionSchema = selectionSchema.extend({routeName: taskNameSchema.optional()})
const sha = z.string().regex(/^[a-fA-F0-9]{64}$/)
const reportSchema = z.object({
    isSuccess: z.boolean(),
    deviceType: z.literal('STD500'),
    blockReasons: z.array(z.string()),
    deviceReport: z
        .object({
            isSuccess: z.boolean().optional(),
            status: z.string().optional(),
            deviceCommitted: z.boolean().optional(),
            databaseBindingUpdated: z.boolean().optional(),
            deviceWriteOutcomeUnknown: z.boolean().optional(),
            problems: z.array(z.string()).optional(),
            readOnly: z.boolean().optional(),
            deviceWriteCommandsSent: z.boolean().optional(),
        })
        .nullable(),
})
type Prepared = {armToken: string; semanticSha256: string; physicalPointCount: number}

/** Подготавливает и выполняет передачу одного сохранённого маршрута на подключённый СТД-500. */
export const std500ModelExchange = {
    async prepare(input: z.infer<typeof uploadSelectionSchema>): Promise<Prepared> {
        const selection = parseSchema(uploadSelectionSchema, input)
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.std500ModelRouteUploadPrepareRequest,
                data: selection,
            },
            (data) => {
                const report = parseSchema(
                    reportSchema.extend({
                        selection: uploadSelectionSchema,
                        routeTaskPreview: z.object({
                            selectedRouteCount: z.literal(1),
                            physicalPointCount: z.int().positive(),
                        }),
                        preparedArm: z.object({
                            semanticSha256: sha,
                            opaqueArmToken: z.string().min(1),
                            operation: z.literal('upload'),
                        }),
                    }),
                    data,
                )
                if (
                    !report.isSuccess ||
                    !report.deviceReport ||
                    report.deviceReport.isSuccess === false ||
                    report.blockReasons.length ||
                    report.selection.uid !== selection.uid ||
                    report.selection.measureRouteId !== selection.measureRouteId ||
                    (selection.routeName !== undefined &&
                        report.selection.routeName !== selection.routeName) ||
                    report.deviceReport.readOnly !== true ||
                    report.deviceReport.deviceWriteCommandsSent !== false
                )
                    throw new Error(
                        report.blockReasons.join('; ') ||
                            'Не удалось подготовить выбранный маршрут',
                    )
                return {
                    armToken: report.preparedArm.opaqueArmToken,
                    semanticSha256: report.preparedArm.semanticSha256,
                    physicalPointCount: report.routeTaskPreview.physicalPointCount,
                }
            },
            {timeoutMs: config.dataImport.operatorTimeoutMs},
        )
    },
    async execute(prepared: Prepared): Promise<RouteUploadResult> {
        const arm = parseSchema(
            z.object({armToken: z.string().min(1), semanticSha256: sha}),
            prepared,
        )
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.std500ModelRouteUploadExecuteRequest,
                data: {
                    armToken: arm.armToken,
                    expectedArmSha256: arm.semanticSha256,
                    confirmation: 'WRITE_PREPARED_STD500_PRODUCTION_ROUTE',
                },
            },
            (data) => {
                const report = parseSchema(reportSchema, data)
                const result = report.deviceReport
                const reasons = [...report.blockReasons, ...(result?.problems ?? [])]
                if (
                    result?.deviceWriteOutcomeUnknown !== true &&
                    result?.deviceCommitted === true
                ) {
                    if (
                        result.status === 'Committed' &&
                        result.databaseBindingUpdated === true &&
                        report.isSuccess &&
                        !reasons.length
                    )
                        return {
                            state: 'ready',
                            message: 'Маршрут загружен в анализатор.',
                            reasons,
                            writeLocked: false,
                        }
                    return {
                        state: 'partial',
                        message:
                            'Маршрут записан, но сохранение привязки не подтверждено. Не отправляйте маршрут повторно.',
                        reasons,
                        writeLocked: true,
                    }
                }
                if (
                    result?.deviceCommitted === false &&
                    result.deviceWriteOutcomeUnknown === false &&
                    ['BlockedBeforeDeviceIo', 'BlockedBeforeCmd31', 'DeviceNonCommit'].includes(
                        result.status ?? '',
                    )
                )
                    return {
                        state: 'error',
                        message: 'Маршрут не записан в анализатор.',
                        reasons,
                        writeLocked: false,
                    }
                return {
                    state: 'uncertain',
                    message:
                        'Результат записи не определён. Повторная передача заблокирована до проверки состояния прибора.',
                    reasons,
                    writeLocked: true,
                }
            },
            {timeoutMs: config.dataImport.operatorTimeoutMs},
        )
    },
}
