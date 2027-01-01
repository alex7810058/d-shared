import {
    skipToken,
    useIsMutating,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query'
import {useEffect} from 'react'
import {toast} from 'sonner'

import {
    defaultRepairJobs,
    readApplicationSettings,
    useInstallVibration,
} from '@/entities/application-settings'
import type {DiagnosisRun, TemporaryHighLimit} from '@/entities/diagnosis'
import {useSessionStore} from '@/entities/session'
import {queryKeys, RequestContextChangedError} from '@/shared/api'

import {
    DiagnosisCancelledError,
    diagnosisProblem,
    UnknownDiagnosisResultError,
} from '../api/diagnosis-errors'
import {getDiagnosisLaunchResult} from '../api/diagnosis-launch-control'
import {
    launchDiagnosis,
    ManualInputsRequired,
    MissingProcessorsError,
    type DiagnosisProgress,
    type DiagnosisProgressKey,
} from '../api/diagnosis-launch-repository'
import {recoverDiagnosis} from '../api/diagnosis-recovery'
import type {DiagnosisLaunchRequest} from '../model/diagnosis-launch'
import {
    createDiagnosisNotification,
    diagnosisToastId,
    showDiagnosisPreparation,
} from './diagnosis-notification'
import {readSavedLaunch, restorePreviousDiagnosis, saveLaunch} from './diagnosis-session'

export type DiagnosisLaunchState = {
    revision: number
    progress: DiagnosisProgress | null
    completedRun: DiagnosisRun | null
}

const initialState: DiagnosisLaunchState = {revision: 0, progress: null, completedRun: null}

// Страница может закрыться и открыться заново, пока загружается история.
const preparations = new Map<number, () => void>()

/** До отправки только последняя подготовка агрегата может запустить расчёт или убрать уведомление. */
export function beginDiagnosisPreparation(uid: number) {
    preparations.get(uid)?.()
    const isCurrent = () => preparations.get(uid) === release
    const unsubscribe = useSessionStore.subscribe((state, previous) => {
        if (state.sessionId !== previous.sessionId) dismiss()
    })
    function release() {
        unsubscribe()
        preparations.delete(uid)
    }
    function dismiss() {
        if (!isCurrent()) return
        release()
        toast.dismiss(diagnosisToastId(uid))
    }
    preparations.set(uid, release)
    showDiagnosisPreparation(uid)
    return {isCurrent, dismiss}
}

/** Запускает диагноз и обновляет данные после успешного сохранения. */
export function useDiagnosisLaunch(uid: number, restore = false) {
    const client = useQueryClient()
    const user = useSessionStore((state) => state.user)
    const sessionId = useSessionStore((state) => state.sessionId)
    const installVibration = useInstallVibration(sessionId)
    const storageKey = user ? `diez:diagnosis:${user.id}:${uid}` : undefined
    const toastId = diagnosisToastId(uid)
    const queryKey = queryKeys.home.diagnosisLaunch(uid)
    const {data = initialState} = useQuery<DiagnosisLaunchState>({
        queryKey,
        queryFn: skipToken,
        gcTime: Infinity,
    })
    const mutationKey = queryKeys.home.runDiagnosis(uid)
    const pending = useIsMutating({mutationKey, exact: true}) > 0
    const mutation = useMutation({
        mutationKey,
        // TanStack сохраняет meta на момент команды, даже если функцию обновит новый рендер.
        meta: {sessionId},
        mutationFn: async (request: DiagnosisLaunchRequest | DiagnosisProgressKey, {meta}) => {
            if (meta?.sessionId !== useSessionStore.getState().sessionId)
                throw new RequestContextChangedError()
            preparations.get(uid)?.()
            const controller = new AbortController()
            const unsubscribe = useSessionStore.subscribe((state) => {
                if (state.sessionId !== sessionId && !controller.signal.aborted) {
                    controller.abort()
                    toast.dismiss(toastId)
                }
            })
            let pollError = false
            const notice = createDiagnosisNotification(uid, controller.signal)
            try {
                const onProgress = (value: DiagnosisProgress) => {
                    if (pollError) notice.warning('')
                    pollError = false
                    client.setQueryData<DiagnosisLaunchState>(queryKey, (previous) => {
                        if (!previous) return
                        const snapshot = previous.progress
                        return {
                            ...previous,
                            progress: value.found
                                ? {
                                      ...value,
                                      dpCompleted: value.dpCompleted ?? snapshot?.dpCompleted,
                                      dpTotal: value.dpTotal ?? snapshot?.dpTotal,
                                      dsCompleted: value.dsCompleted ?? snapshot?.dsCompleted,
                                      dsTotal: value.dsTotal ?? snapshot?.dsTotal,
                                  }
                                : null,
                        }
                    })
                    notice.update(
                        client.getQueryData<DiagnosisLaunchState>(queryKey)?.progress ?? null,
                    )
                }
                const manual = !('progressId' in request)
                const saved = manual ? storageKey && readSavedLaunch(storageKey, uid) : request
                if (saved) {
                    notice.start(saved)
                    const previous = await notice.untilCancelled(
                        restorePreviousDiagnosis(
                            saved,
                            controller.signal,
                            onProgress,
                            manual,
                            (text) => notice.warning(text),
                        ),
                    )
                    if (previous) return previous
                    controller.signal.throwIfAborted()
                    if (storageKey) saveLaunch(storageKey)
                }
                const settings = readApplicationSettings(user?.id)
                let key: DiagnosisProgressKey | undefined
                try {
                    await notice.untilCancelled(
                        launchDiagnosis(uid, request, {
                            installVibration,
                            prognosis: settings.prognosis,
                            repairJobs: settings.repairJobs ?? defaultRepairJobs,
                            onVibrationInstalled: () => {
                                if (useSessionStore.getState().sessionId !== sessionId) return
                                for (const key of [
                                    queryKeys.database.aggregates,
                                    queryKeys.home.concreteConfigurations,
                                    queryKeys.home.stateGraph,
                                    queryKeys.home.parameterTargets,
                                    queryKeys.home.diagnosisRoute(uid),
                                    queryKeys.catalogs.all,
                                ])
                                    void client.invalidateQueries({queryKey: key})
                            },
                            temporaryHighLimits: client.getQueryData<TemporaryHighLimit[]>(
                                queryKeys.home.temporaryHighLimits(uid),
                            ),
                            signal: controller.signal,
                            onStart: (launchKey) => {
                                key = request.confirmedPreprocessing
                                    ? {...launchKey, confirmedPreprocessing: true}
                                    : launchKey
                                if (storageKey) saveLaunch(storageKey, key)
                                notice.start(key)
                            },
                            onProgress,
                            onPollError: (error) => {
                                if (!pollError)
                                    notice.warning(
                                        'Не удалось получить прогресс диагностирования. ' +
                                            diagnosisProblem(
                                                error,
                                                'Проверьте соединение с расчётным сервером.',
                                            ),
                                    )
                                pollError = true
                            },
                        }),
                    )
                } catch (error) {
                    if (!key || !(error instanceof UnknownDiagnosisResultError)) throw error
                    return await notice.untilCancelled(
                        recoverDiagnosis(key, controller.signal, onProgress, false, error),
                    )
                }
                controller.signal.throwIfAborted()
                notice.verifying()
                const result = key && (await getDiagnosisLaunchResult(key).catch(() => null))
                if (!result) throw new UnknownDiagnosisResultError()
                return result
            } finally {
                controller.abort()
                unsubscribe()
            }
        },
        retry: false,
        onMutate: (_, {meta}) => {
            if (meta?.sessionId !== useSessionStore.getState().sessionId) return
            if (!preparations.has(uid)) beginDiagnosisPreparation(uid)
            client.setQueryData<DiagnosisLaunchState>(queryKey, (previous) => ({
                ...(previous ?? initialState),
                progress: null,
            }))
        },
        onError: (error, _request, _context, {meta}) => {
            if (meta?.sessionId !== useSessionStore.getState().sessionId) return
            if (error instanceof MissingProcessorsError || error instanceof ManualInputsRequired) {
                toast.dismiss(toastId)
                return
            }
            const options = {
                id: toastId,
                icon: undefined,
                description: diagnosisProblem(error, 'Проверьте соединение с расчётным сервером.'),
                duration: 10000,
            }
            if (error instanceof UnknownDiagnosisResultError) {
                toast.warning('Не удалось подтвердить запись диагноза', options)
                return
            }
            if (storageKey) saveLaunch(storageKey)
            if (error instanceof DiagnosisCancelledError)
                toast.info('Диагностирование отменено', options)
            else toast.error('Не удалось поставить диагноз', options)
        },
        onSuccess: (completedRun, _request, _context, {meta}) => {
            if (meta?.sessionId !== useSessionStore.getState().sessionId || !completedRun) return
            if (storageKey) saveLaunch(storageKey)
            if (completedRun.repairJobsUnavailable)
                toast.warning('Диагноз сохранён, но обновить список работ для наряда не удалось', {
                    id: toastId,
                    icon: undefined,
                    description: undefined,
                })
            else
                toast.success('Диагноз поставлен', {
                    id: toastId,
                    icon: undefined,
                    description: undefined,
                })
            // Незавершённое первое чтение ещё может вернуть состояние до записи диагноза.
            for (const key of [
                queryKeys.equipment.legacyTreeState(uid),
                queryKeys.home.latestDiagnosis(uid),
                queryKeys.home.vibrationMeasurements(uid),
                queryKeys.home.diagnosisHistory(uid),
                queryKeys.home.diagnosisRuns(uid),
            ]) {
                void client
                    .cancelQueries({queryKey: key})
                    .then(() => client.invalidateQueries({queryKey: key}))
            }
            // Прогноз тренда отправляет сами точки. Пока перечитываем историю,
            // нельзя передавать на расчёт значения до обновления диагноза.
            void client.resetQueries({queryKey: queryKeys.home.trendHistoryForUnit(uid)})
            void client.resetQueries({queryKey: queryKeys.home.trendDefectsForUnit(uid)})
            client.setQueryData<DiagnosisLaunchState>(queryKey, (previous) => ({
                ...(previous ?? initialState),
                revision: (previous?.revision ?? 0) + 1,
                completedRun,
            }))
        },
    })
    const {mutate} = mutation
    useEffect(() => {
        if (!restore || !storageKey || preparations.has(uid)) return
        if (client.isMutating({mutationKey: queryKeys.home.runDiagnosis(uid), exact: true})) return
        const saved = readSavedLaunch(storageKey, uid)
        if (saved) mutate(saved)
    }, [client, mutate, restore, storageKey, uid])
    return {mutation, pending, ...data}
}
