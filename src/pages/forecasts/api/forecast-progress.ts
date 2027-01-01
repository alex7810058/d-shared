import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'

export type ForecastKey = {uid: number; diagnosticRouteId: number; date: string; progressId: string}

function identity(key: ForecastKey) {
    return z.object({
        uid: z.literal(key.uid),
        diagnosticRouteId: z.literal(key.diagnosticRouteId),
        progressId: z.literal(key.progressId),
        // Календарь запрашивает целые секунды, ответ может прийти в UTC.
        date: z.iso
            .datetime({offset: true})
            .refine(
                (value) => Date.parse(value) === Date.parse(key.date) && !/\.\d*[1-9]/.test(value),
            ),
    })
}

/** Читает прогресс выбранного запуска, не подставляя проценты при отсутствии данных. */
export function getForecastProgress(key: ForecastKey, isCurrent: () => boolean) {
    return diezApi.request(
        {iface: apiIfaces.diaes, method: apiMethods.getDiagnosisProgress, data: key},
        (data) =>
            identity(key)
                .extend({
                    found: z.boolean(),
                    status: z.string(),
                    isTerminal: z.boolean().nullish(),
                    stage: z.string().nullish(),
                    percentScope: z.string().nullish(),
                    percent: z.number().min(0).max(100).nullish(),
                    workPhase: z.string().nullish(),
                })
                .parse(data),
        {timeoutMs: config.diezApi.diagnosisProgressTimeoutMs, isCurrent},
    )
}

/** Останавливает расчёт до начала записи и проверяет, к какому запуску относится ответ. */
export function cancelForecast(key: ForecastKey, isCurrent: () => boolean) {
    return diezApi.request(
        {iface: apiIfaces.diaes, method: apiMethods.cancelDiagnosis, data: key},
        (data) =>
            identity(key)
                .extend({
                    status: z.enum(['Cancelled', 'AlreadyCompleted', 'WriteStarted', 'NotFound']),
                })
                .parse(data),
        {timeoutMs: config.diezApi.diagnosisCancelTimeoutMs, isCurrent},
    )
}
