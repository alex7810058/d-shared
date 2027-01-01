import {
    DiagnosisCancelledError,
    DiagnosisError,
    UnknownDiagnosisResultError,
} from './diagnosis-errors'
import {getDiagnosisLaunchResult} from './diagnosis-launch-control'
import {
    resumeDiagnosis,
    type DiagnosisProgress,
    type DiagnosisProgressKey,
} from './diagnosis-launch-repository'

/** После утраты ответа сначала проверяет архив, даже если Hub больше не хранит прогресс. */
export async function recoverDiagnosis(
    savedKey: DiagnosisProgressKey,
    signal: AbortSignal,
    onProgress: (value: DiagnosisProgress) => void,
    manualRetry: boolean,
    unknown?: UnknownDiagnosisResultError,
) {
    const {confirmedPreprocessing, ...key} = savedKey
    signal.throwIfAborted()
    const saved = await getDiagnosisLaunchResult(key).catch(() => undefined)
    if (saved) return saved
    signal.throwIfAborted()
    if (saved === null && unknown?.measurementRejected) throw new DiagnosisError(unknown.message)
    const progress = await resumeDiagnosis(key, signal, onProgress).catch(() => undefined)
    signal.throwIfAborted()
    if (progress?.status === 'Cancelled')
        throw new DiagnosisCancelledError(
            confirmedPreprocessing ? 'Обработанные измерения сохранены.' : '',
        )
    const completed = await getDiagnosisLaunchResult(key).catch(() => undefined)
    if (completed) return completed
    // Failed возможен и при потере подтверждения после записи диагноза.
    if (progress?.status === 'Rejected')
        throw new DiagnosisError('Диагностика завершилась с ошибкой.')
    // Только повторное действие оператора может начать новый расчёт после исчезновения снимка.
    if (manualRetry && progress !== undefined && completed === null) return null
    throw unknown ?? new UnknownDiagnosisResultError()
}
