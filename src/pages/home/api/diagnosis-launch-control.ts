import type {DiagnosisRun} from '@/entities/diagnosis'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {DiagnosisProgressKey} from './diagnosis-launch-repository'

function fraction(date: string) {
    return date.match(/\.(\d+)/)?.[1]?.replace(/0+$/, '') ?? ''
}

/** Передаёт только идентификаторы запуска, оставляя сведения о согласии во вкладке. */
function diagnosisLaunchIdentity({uid, diagnosticRouteId, date, progressId}: DiagnosisProgressKey) {
    return {uid, diagnosticRouteId, date, progressId}
}

/** Сверяет время до последнего знака дробной секунды, включая ответ в другом часовом поясе. */
export function matchesDiagnosisLaunch(data: Record<string, unknown>, key: DiagnosisProgressKey) {
    return (
        data.uid === key.uid &&
        data.diagnosticRouteId === key.diagnosticRouteId &&
        data.progressId === key.progressId &&
        typeof data.date === 'string' &&
        Date.parse(data.date) === Date.parse(key.date) &&
        fraction(data.date) === fraction(key.date)
    )
}

/** Возвращает запись, сохранённую именно этим запуском диагностики. */
export function getDiagnosisLaunchResult(key: DiagnosisProgressKey) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosisLaunchResult,
            data: diagnosisLaunchIdentity(key),
        },
        (data): (DiagnosisRun & {repairJobsUnavailable?: boolean}) | null => {
            const result = data as Record<string, unknown> | null
            if (result?.found === false) return null
            if (
                result?.found !== true ||
                !matchesDiagnosisLaunch(result, key) ||
                typeof result.runId !== 'number' ||
                !Number.isSafeInteger(result.runId) ||
                result.runId <= 0
            )
                throw new Error('Некорректное подтверждение записи диагноза')
            return {
                id: result.runId,
                date: key.date,
                ...(result.repairJobsUnavailable === true ? {repairJobsUnavailable: true} : {}),
            }
        },
        {timeoutMs: 5000},
    )
}

/** Запрашивает отмену одного запуска и проверяет, что ответ относится к нему. */
export function cancelDiagnosis(key: DiagnosisProgressKey, signal?: AbortSignal) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.cancelDiagnosis,
            data: diagnosisLaunchIdentity(key),
        },
        (data) => {
            const result = data as Record<string, unknown> | null
            const status = result?.status
            if (
                !result ||
                !matchesDiagnosisLaunch(result, key) ||
                (status !== 'Cancelled' &&
                    status !== 'AlreadyCompleted' &&
                    status !== 'WriteStarted' &&
                    status !== 'NotFound')
            )
                throw new Error('Некорректный ответ на отмену диагностирования')
            return status
        },
        {timeoutMs: 20000, isCurrent: () => !signal?.aborted},
    )
}
