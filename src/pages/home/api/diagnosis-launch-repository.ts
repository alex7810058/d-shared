import type {PrognosisSettings, RepairJobsSettings} from '@/entities/application-settings'
import type {TemporaryHighLimit} from '@/entities/diagnosis'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {createUuid} from '@/shared/lib/uuid'

import type {DiagnosisLaunchRequest} from '../model/diagnosis-launch'
import {manualInputsSchema, type ManualInput} from '../model/diagnosis-manual-input'
import {
    DiagnosisCancelledError,
    DiagnosisError,
    diagnosisProblem,
    UnknownDiagnosisResultError,
} from './diagnosis-errors'
import {matchesDiagnosisLaunch} from './diagnosis-launch-control'

export type DiagnosisProgress = {
    found: boolean
    status: string
    isTerminal?: boolean
    stage?: string | null
    contractVersion: string
    workPhase?: 'DP' | 'DS' | null
    percent?: number | null
    percentScope?: string | null
    dpCompleted?: number | null
    dpTotal?: number | null
    dsCompleted?: number | null
    dsTotal?: number | null
}

export type DiagnosisProgressKey = DiagnosisLaunchRequest & {
    uid: number
    progressId: string
}

const progressInterval = 300
const recoveryInterval = 1500
const unknownResult =
    'Результат сохранения неизвестен. Проверьте историю диагнозов перед повторным запуском.'

function isTimeout(error: unknown): boolean {
    return error instanceof Error && /timeout|timed out|тайм-аут/i.test(error.message)
}

function getDiagnosisProgress(key: DiagnosisProgressKey) {
    return diezApi.request(
        {iface: apiIfaces.diaes, method: apiMethods.getDiagnosisProgress, data: key},
        (data) => {
            if (!data || typeof data !== 'object' || Array.isArray(data))
                throw new Error('Некорректный ответ прогресса диагностики')
            const snapshot = data as Record<string, unknown>
            const {stage, isTerminal, percent} = snapshot
            const counters = [
                snapshot.dpCompleted,
                snapshot.dpTotal,
                snapshot.dsCompleted,
                snapshot.dsTotal,
            ]
            if (
                typeof snapshot.found !== 'boolean' ||
                typeof snapshot.status !== 'string' ||
                (stage != null && typeof stage !== 'string') ||
                (isTerminal != null && typeof isTerminal !== 'boolean') ||
                (percent != null && (typeof percent !== 'number' || !Number.isFinite(percent))) ||
                counters.some(
                    (value) =>
                        value != null &&
                        (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0),
                )
            )
                throw new Error('Некорректный ответ прогресса диагностики')
            if (!matchesDiagnosisLaunch(snapshot, key))
                throw new Error('Несовпадение ключа прогресса диагностики')
            return data as DiagnosisProgress
        },
        {timeoutMs: 5000},
    )
}

/** Наблюдает за ранее запущенным расчётом до его завершения или исчезновения снимка. */
export async function resumeDiagnosis(
    key: DiagnosisProgressKey,
    signal: AbortSignal,
    onProgress: (value: DiagnosisProgress) => void,
): Promise<DiagnosisProgress | null> {
    let missing = 0
    let failures = 0
    const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
    while (true) {
        signal.throwIfAborted()
        let progress: DiagnosisProgress
        try {
            progress = await getDiagnosisProgress(key)
            failures = 0
        } catch (error) {
            signal.throwIfAborted()
            if (++failures === 3) throw error
            await wait(recoveryInterval)
            continue
        }
        signal.throwIfAborted()
        if (progress.found) {
            missing = 0
            if (
                progress.isTerminal ||
                ['Succeeded', 'Failed', 'Rejected', 'Cancelled'].includes(progress.status)
            )
                return progress
            onProgress(progress)
        } else if (++missing === 3) {
            return null
        }
        await wait(progress.found ? progressInterval : recoveryInterval)
    }
}

export class ManualInputsRequired extends DiagnosisError {
    readonly uid: number
    readonly fields: ManualInput[]

    constructor(uid: number, fields: ManualInput[]) {
        super('Значения технологических параметров')
        this.uid = uid
        this.fields = fields
    }
}

export class MissingProcessorsError extends DiagnosisError {
    readonly uid: number
    readonly revision: string
    readonly names: string[]
    readonly requiresPreprocessing: boolean

    constructor(uid: number, revision: string, names: string[], requiresPreprocessing: boolean) {
        super('Критическая ошибка конфигурации')
        this.uid = uid
        this.revision = revision
        this.names = names
        this.requiresPreprocessing = requiresPreprocessing
    }
}

async function checkLaunch(
    uid: number,
    {
        diagnosticRouteId,
        date,
        manualSourceRunId,
        manualValues,
        confirmedMissingProcessors,
        confirmedPreprocessing = false,
    }: DiagnosisLaunchRequest,
    signal?: AbortSignal,
    beforeVibration = false,
) {
    const pending = Symbol('обновление плана')
    // Уставка и активность могут потребовать двух последовательных обновлений плана Hub.
    const deadline = Date.now() + 120_000
    const read = () =>
        diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.getDiagnosisLaunchInfo,
                data: {
                    uid,
                    diagnosticRouteId,
                    ...(manualSourceRunId && !manualValues ? {manualSourceRunId, date} : {}),
                },
            },
            (data) => {
                if (!data || typeof data !== 'object' || Array.isArray(data))
                    throw new Error('Некорректный ответ проверки готовности диагностики')
                const info = data as Record<string, unknown>
                if (
                    typeof info.canRun !== 'boolean' ||
                    !Array.isArray(info.blockers) ||
                    !info.blockers.every((item) => typeof item === 'string')
                )
                    throw new Error('Некорректный ответ проверки готовности диагностики')
                // После правки уставки или активности Hub временно скрывает старый план.
                // Повторяем только чтение допуска, пока не вернутся поля ввода и правила.
                if (info.catalogRefreshPending === true) {
                    if (Date.now() < deadline) return pending
                    throw new DiagnosisError(
                        'Сервер не подтвердил обновление плана диагностики за две минуты. Расчёт не запущен.',
                    )
                }
                // У агрегата без рабочих ДС план может впервые появиться при установке
                // вибрации. Все остальные причины недоступности учитываем до записи.
                const awaitingPlan =
                    beforeVibration &&
                    info.runtimeAdmissionVerified === true &&
                    info.blockers.length === 1 &&
                    info.blockers[0] === 'DIAES_RUNTIME_PLAN_NOT_ADMITTED'
                if (!info.canRun && !awaitingPlan) {
                    if (
                        info.canCalculateWithoutStore === true &&
                        info.storeResultSupported === false &&
                        info.blockers.length === 1 &&
                        info.blockers[0] === 'DIAES_RUNTIME_PLAN_NOT_ADMITTED'
                    )
                        throw new DiagnosisError(
                            'Для выбранного маршрута доступен только расчёт без сохранения. С главной страницы такой расчёт запустить нельзя.',
                        )
                    const admission = info.runtimeAdmission
                    const reason =
                        admission &&
                        typeof admission === 'object' &&
                        'reason' in admission &&
                        typeof admission.reason === 'string'
                            ? admission.reason
                            : ''
                    throw new DiagnosisError(
                        [
                            ...new Set(
                                info.blockers.map((code) =>
                                    diagnosisProblem(
                                        Error(
                                            code === 'DIAES_RUNTIME_PLAN_NOT_ADMITTED'
                                                ? `${code} ${reason}`
                                                : code,
                                        ),
                                        'Диагностика недоступна',
                                    ),
                                ),
                            ),
                        ].join('. ') || 'Диагностика недоступна',
                    )
                }
                const missing = info.missingProcessors
                if (missing == null) {
                    if (confirmedMissingProcessors)
                        throw new DiagnosisError(
                            'Конфигурация изменилась. Запустите диагностику заново.',
                        )
                    return info.manualInputs
                }
                if (
                    typeof missing !== 'object' ||
                    !('revision' in missing) ||
                    typeof missing.revision !== 'string' ||
                    !/^[a-f0-9]{64}$/i.test(missing.revision) ||
                    !('states' in missing) ||
                    !Array.isArray(missing.states) ||
                    missing.states.length === 0
                )
                    throw new DiagnosisError('Не удалось проверить список отключаемых состояний')
                const names = missing.states.map((item: unknown) => {
                    if (
                        !item ||
                        typeof item !== 'object' ||
                        !('name' in item) ||
                        typeof item.name !== 'string' ||
                        !item.name ||
                        !('blockName' in item) ||
                        typeof item.blockName !== 'string'
                    )
                        throw new DiagnosisError(
                            'Не удалось проверить название отключаемого состояния',
                        )
                    return item.blockName + ' — ' + item.name
                })
                const requiresPreprocessing =
                    'requiresPreprocessing' in missing && missing.requiresPreprocessing === true
                if (
                    confirmedMissingProcessors !== missing.revision ||
                    confirmedPreprocessing !== requiresPreprocessing
                )
                    throw new MissingProcessorsError(
                        uid,
                        missing.revision,
                        names,
                        requiresPreprocessing,
                    )
                return info.manualInputs
            },
        )
    let manualInputs = await read()
    while (manualInputs === pending) {
        await new Promise<void>((resolve) => setTimeout(resolve, 500))
        signal?.throwIfAborted()
        manualInputs = await read()
    }
    signal?.throwIfAborted()
    if (manualInputs != null && !manualValues) {
        const fields = manualInputsSchema.safeParse(manualInputs)
        if (!fields.success)
            throw new DiagnosisError('Не удалось прочитать технологические параметры')
        if (fields.data.length) throw new ManualInputsRequired(uid, fields.data)
    }
}

/** Запускает и сохраняет диагноз на выбранное время по выбранному маршруту. */
export async function launchDiagnosis(
    uid: number,
    request: DiagnosisLaunchRequest,
    options?: {
        installVibration?: boolean
        onVibrationInstalled?: () => void
        prognosis?: Partial<PrognosisSettings>
        repairJobs?: RepairJobsSettings
        temporaryHighLimits?: TemporaryHighLimit[]
        signal?: AbortSignal
        onStart?: (key: DiagnosisProgressKey) => void
        onProgress?: (value: DiagnosisProgress) => void
        onPollError?: (error: unknown) => void
    },
): Promise<void> {
    const {
        diagnosticRouteId,
        date,
        manualValues,
        confirmedMissingProcessors,
        confirmedPreprocessing = false,
    } = request
    if (!Number.isFinite(Date.parse(date)))
        throw new DiagnosisError('Выберите корректную дату измерения')
    // В Legacy ручной ввод и согласие на отключение процессоров предшествуют записи.
    options?.signal?.throwIfAborted()
    await checkLaunch(uid, request, options?.signal, options?.installVibration)
    // При пропуске удалённых ДС сервер сначала обрабатывает сигналы, затем сам
    // сверяет версию плана до и после установки в рамках этого же запуска.
    const installDuringRun = options?.installVibration && !!confirmedMissingProcessors
    if (options?.installVibration && !installDuringRun) {
        options.signal?.throwIfAborted()
        // При потере ответа установка уже могла зафиксироваться до обновления плана Hub.
        let mayHaveChanged = true
        try {
            mayHaveChanged = await diezApi.request(
                {
                    iface: apiIfaces.diaes,
                    method: apiMethods.prepareDiagnosisVibration,
                    data: {uid, diagnosticRouteId, date},
                },
                (data) => {
                    if (
                        !data ||
                        typeof data !== 'object' ||
                        !('changed' in data) ||
                        typeof data.changed !== 'boolean'
                    )
                        throw new DiagnosisError(
                            'Не удалось проверить установку параметров вибрации',
                        )
                    return data.changed
                },
                {
                    timeoutMs: config.diezApi.diagnosisVibrationTimeoutMs,
                    isCurrent: () => !options.signal?.aborted,
                },
            )
        } finally {
            if (mayHaveChanged) options.onVibrationInstalled?.()
        }
        options.signal?.throwIfAborted()
        await checkLaunch(uid, request, options.signal)
    }
    const key = {
        uid,
        diagnosticRouteId,
        date,
        progressId: createUuid(),
    }
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let finish!: (status: string) => void
    const terminal = new Promise<string>((resolve) => {
        finish = resolve
    })
    let polling: Promise<void> | undefined
    function schedulePoll() {
        polling = poll()
    }
    async function poll() {
        if (stopped || options?.signal?.aborted) return
        try {
            const progress = await getDiagnosisProgress(key)
            if (!stopped && !options?.signal?.aborted) {
                if (
                    progress.found &&
                    (progress.status === 'Succeeded' || progress.status === 'Cancelled')
                ) {
                    finish(progress.status)
                    return
                }
                options?.onProgress?.(progress)
                if (
                    progress.found &&
                    (progress.isTerminal ||
                        progress.status === 'Failed' ||
                        progress.status === 'Rejected')
                ) {
                    // Дадим исходному ответу доставить подробную причину отказа.
                    timer = setTimeout(() => finish(progress.status), recoveryInterval)
                    return
                }
            }
        } catch (error) {
            if (!stopped && !options?.signal?.aborted && !isTimeout(error))
                options?.onPollError?.(error)
        }
        if (!stopped && !options?.signal?.aborted)
            timer = setTimeout(schedulePoll, progressInterval)
    }
    try {
        options?.onStart?.(key)
        const run = diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.runDiagnosis,
                data: {
                    ...key,
                    ...(options?.temporaryHighLimits?.length
                        ? {temporaryHighLimits: options.temporaryHighLimits}
                        : {}),
                    ...(manualValues?.length ? {manualValues} : {}),
                    ...(options?.prognosis ? {prognosis: options.prognosis} : {}),
                    ...(options?.repairJobs ? {repairJobs: options.repairJobs} : {}),
                    storeResult: true,
                    ...(installDuringRun ? {installVibration: true} : {}),
                    ...(confirmedMissingProcessors ? {confirmedMissingProcessors} : {}),
                    ...(confirmedMissingProcessors && confirmedPreprocessing
                        ? {preprocessStoredAcoustics: {apply: true, provenScale: 0}}
                        : {}),
                },
            },
            (data) => {
                if (!data || typeof data !== 'object' || Array.isArray(data))
                    throw new DiagnosisError(unknownResult)
                const result = data as Record<string, unknown>
                if (
                    typeof result.date !== 'string' ||
                    !Number.isFinite(Date.parse(result.date)) ||
                    !Array.isArray(result.states) ||
                    !result.summary ||
                    typeof result.summary !== 'object' ||
                    Array.isArray(result.summary)
                )
                    throw new DiagnosisError(unknownResult)
            },
            {
                timeoutMs:
                    config.diezApi.diagnosisTimeoutMs +
                    (installDuringRun ? config.diezApi.diagnosisVibrationTimeoutMs : 0),
                isCurrent: () => !options?.signal?.aborted,
            },
        )
        schedulePoll()
        const status = await Promise.race([run, terminal])
        if (status === 'Cancelled')
            throw new DiagnosisCancelledError(
                confirmedPreprocessing ? 'Обработанные измерения сохранены.' : '',
            )
        if (status === 'Rejected')
            throw new DiagnosisError('Сервер отклонил запуск диагностирования.')
        if (status !== undefined && status !== 'Succeeded') throw new UnknownDiagnosisResultError()
    } catch (error) {
        if (error instanceof DiagnosisCancelledError) throw error
        const fallback = isTimeout(error)
            ? 'Время ожидания истекло. Результат сохранения неизвестен. Проверьте историю диагнозов перед повторным запуском.'
            : unknownResult
        if (error instanceof Error && error.message.includes('DIAES_DIAGNOSIS_CANCELLED')) {
            const committed = error.message.includes(
                'DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED',
            )
            throw new DiagnosisCancelledError(committed ? 'Обработанные измерения сохранены.' : '')
        }
        const message = diagnosisProblem(error, fallback)
        if (
            message === fallback ||
            message === unknownResult ||
            (error instanceof Error &&
                error.message.includes(
                    'DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED',
                ))
        ) {
            stopped = true
            await polling
            throw new UnknownDiagnosisResultError(message, error)
        }
        throw new DiagnosisError(message, {cause: error})
    } finally {
        stopped = true
        clearTimeout(timer)
        // Установка могла сохраниться даже при потере ответа о диагнозе.
        if (installDuringRun) options?.onVibrationInstalled?.()
    }
}
