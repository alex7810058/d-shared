import {
    DiagnosisCancelledError,
    DiagnosisError,
    UnknownDiagnosisResultError,
} from '../api/diagnosis-errors'
import type {DiagnosisProgress, DiagnosisProgressKey} from '../api/diagnosis-launch-repository'
import {recoverDiagnosis} from '../api/diagnosis-recovery'

/** Проверяет сохранённый ключ запуска перед восстановлением в этой вкладке. */
export function readSavedLaunch(storageKey: string, uid: number): DiagnosisProgressKey | undefined {
    try {
        const key: Partial<DiagnosisProgressKey> | null = JSON.parse(
            sessionStorage.getItem(storageKey) ?? 'null',
        )
        if (
            key?.uid === uid &&
            typeof key.diagnosticRouteId === 'number' &&
            Number.isSafeInteger(key.diagnosticRouteId) &&
            key.diagnosticRouteId > 0 &&
            typeof key.date === 'string' &&
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/.test(
                key.date,
            ) &&
            Number.isFinite(Date.parse(key.date)) &&
            typeof key.progressId === 'string' &&
            key.progressId !== '00000000-0000-0000-0000-000000000000' &&
            /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(key.progressId)
        )
            return {
                uid,
                diagnosticRouteId: key.diagnosticRouteId,
                date: key.date,
                progressId: key.progressId.toLowerCase(),
                ...(key.confirmedPreprocessing === true ? {confirmedPreprocessing: true} : {}),
            }
    } catch {
        // Хранилище может быть недоступно или содержать повреждённую запись.
    }
}

/** Сохраняет ключ до подтверждения результата либо очищает его после завершения. */
export function saveLaunch(storageKey: string, key?: DiagnosisProgressKey) {
    try {
        if (key) sessionStorage.setItem(storageKey, JSON.stringify(key))
        else sessionStorage.removeItem(storageKey)
    } catch {
        // Диагностирование доступно и при выключенном хранилище вкладки.
    }
}

/** Продолжает активный расчёт. Предыдущий завершённый запуск не подменяет новый запрос оператора. */
export async function restorePreviousDiagnosis(
    saved: DiagnosisProgressKey,
    signal: AbortSignal,
    onProgress: (progress: DiagnosisProgress) => void,
    manual: boolean,
    warning: (text: string) => void,
) {
    let running = false
    try {
        const result = await recoverDiagnosis(
            saved,
            signal,
            (value) => {
                if (!running && manual) warning('Восстановлен предыдущий расчёт. Новый не запущен.')
                running = true
                onProgress(value)
            },
            manual,
        )
        signal.throwIfAborted()
        if (!manual || running) {
            if (result) return result
            throw new UnknownDiagnosisResultError()
        }
        if (result?.repairJobsUnavailable)
            warning('Предыдущий диагноз сохранён, но обновить список работ для наряда не удалось')
        else if (result) warning('Предыдущий диагноз сохранён')
        else warning('Результат сохранения предыдущего диагноза неизвестен')
    } catch (error) {
        if (
            !manual ||
            running ||
            !(error instanceof DiagnosisError) ||
            error instanceof UnknownDiagnosisResultError
        )
            throw error
        if (error instanceof DiagnosisCancelledError)
            warning(('Предыдущее диагностирование отменено. ' + error.message).trim())
        else warning('Предыдущая диагностика завершилась с ошибкой')
    }
    signal.throwIfAborted()
    return null
}
