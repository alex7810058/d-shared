import {z} from 'zod'

import {parseSchema} from '@/shared/lib/validation'

import type {
    ExchangeTarget,
    PreparedRouteUpload,
    RouteUploadInput,
    RouteUploadResult,
    Std3300RouteUploadInput,
} from '../model/route-exchange'
import {
    exchangeReportSchema,
    legacyUploadArmSchema,
    uploadArmSchema,
} from './route-exchange-schemas'

/** Проверяет семейство и принадлежность ответа выбранному прибору. */
export function parseExchangeReport(data: unknown, target: ExchangeTarget) {
    const report = parseSchema(exchangeReportSchema, data)
    if (report.deviceKey !== target.deviceKey || report.deviceType !== target.family)
        throw new Error('Ответ относится к другому прибору')
    return report
}

/** Проверяет результат подготовки и сохраняет полный arm сервера без пересборки. */
export function parsePreparedUpload(data: unknown, input: RouteUploadInput): PreparedRouteUpload {
    const report = parseExchangeReport(data, input)
    const device = report.deviceReport
    if (!report.isSuccess || !device || report.blockReasons.length || device.isSuccess === false)
        throw new Error(report.blockReasons.join('; ') || 'Не удалось подготовить передачу')
    if (input.family === 'STD500') {
        const arm = parseSchema(
            z.object({
                semanticSha256: z.string().regex(/^[a-fA-F0-9]{64}$/),
                opaqueArmToken: z.string().min(1),
                operation: z.literal('upload'),
                deviceKey: z.literal(input.deviceKey),
            }),
            report.preparedArm,
        )
        return {
            ...input,
            family: 'STD500',
            armToken: arm.opaqueArmToken,
            semanticSha256: arm.semanticSha256,
        }
    }
    const preparation = z.object({isSuccess: z.literal(true)})
    parseSchema(
        'savedRouteName' in input
            ? preparation.extend({
                  uid: z.literal(input.uid),
                  measureRouteId: z.literal(input.measureRouteId),
              })
            : preparation,
        device.productionRouteUploadPrepare,
    )
    const arm = parseStd3300UploadArm(device.productionRouteUploadPreparedArm, input)
    return {...input, arm, semanticSha256: arm.semanticSha256}
}

/** Проверяет прибор, имя задания и порядок маршрутов в подготовленных данных. */
export function parseStd3300UploadArm(data: unknown, input: Std3300RouteUploadInput) {
    if ('savedRouteName' in input) {
        const arm = parseSchema(legacyUploadArmSchema, data)
        if (
            arm.deviceId !== input.deviceKey ||
            arm.uid !== input.uid ||
            arm.measureRouteId !== input.measureRouteId ||
            arm.routeName.trim() !== input.savedRouteName
        )
            throw new Error('Подготовка относится к другому прибору или маршруту')
        return arm
    }
    const arm = parseSchema(uploadArmSchema, data)
    if (
        arm.deviceId !== input.deviceKey ||
        arm.routeName !== input.routeName ||
        arm.usedChannels !== input.usedChannels ||
        arm.selections.length !== input.selections.length ||
        arm.selections.some(
            (selection, index) =>
                selection.uid !== input.selections[index]?.uid ||
                selection.measureRouteId !== input.selections[index]?.measureRouteId,
        )
    )
        throw new Error('Подготовка относится к другому прибору или заданию')
    return arm
}

/** Различает подтверждённую запись, сбой привязки и неопределённый результат без повтора. */
export function parseUploadResult(data: unknown, target: ExchangeTarget): RouteUploadResult {
    const report = parseExchangeReport(data, target)
    const result = parseSchema(
        z
            .object({
                status: z.string(),
                deviceCommitted: z.boolean().optional(),
                databaseBindingUpdated: z.boolean().optional(),
                deviceWriteOutcomeUnknown: z.boolean().optional(),
                problems: z.array(z.string()).optional(),
            })
            .nullable(),
        target.family === 'STD500'
            ? report.deviceReport
            : (report.deviceReport?.productionRouteUploadExecution ?? null),
    )
    const reasons = [...report.blockReasons, ...(result?.problems ?? [])]
    if (result?.deviceWriteOutcomeUnknown !== true && result?.deviceCommitted === true) {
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
                'Маршрут записан в анализатор, но сохранение привязки не подтверждено. Не отправляйте маршрут повторно.',
            reasons,
            writeLocked: true,
        }
    }
    if (
        result &&
        result.deviceCommitted === false &&
        result.deviceWriteOutcomeUnknown === false &&
        ['BlockedBeforeDeviceIo', 'BlockedBeforeCmd31', 'DeviceNonCommit'].includes(result.status)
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
}
