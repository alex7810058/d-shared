import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {diagnosisRepository} from '@/entities/diagnosis'
import {
    DiagnosisRouteMissingError,
    getDiagnosticRoute,
    resolveDiagnosisRoute,
} from '@/entities/route'
import {queryKeys} from '@/shared/api'

import {ManualInputsRequired, MissingProcessorsError} from '../api/diagnosis-launch-repository'
import {getMeasurementDates} from '../api/measurement-dates-repository'
import type {DiagnosisLaunchRequest} from '../model/diagnosis-launch'
import type {ManualValue} from '../model/diagnosis-manual-input'
import {
    beginDiagnosisPreparation,
    useDiagnosisLaunch,
    type DiagnosisLaunchState,
} from './useDiagnosisLaunch'

/** Связывает выбор времени измерений с проверкой истории и запуском диагноза. */
export function useDiagnosisActions(uid: number, enabled: boolean) {
    const {mutation, revision, completedRun, pending} = useDiagnosisLaunch(uid, enabled)
    const client = useQueryClient()
    useEffect(() => {
        if (!enabled || !completedRun) return
        // Открытая панель уже сохранила выбор. При следующем входе нужен последний диагноз.
        client.setQueryData<DiagnosisLaunchState>(queryKeys.home.diagnosisLaunch(uid), (state) =>
            state?.revision === revision && state.completedRun === completedRun
                ? {...state, completedRun: null}
                : undefined,
        )
    }, [client, uid, enabled, completedRun, revision])
    const [dateOpen, setDateOpen] = useState(false)
    const [repeatRequest, setRepeatRequest] = useState<DiagnosisLaunchRequest | null>(null)
    const [checking, setChecking] = useState(false)
    const launching = useRef(false)
    const selectedRoute = getDiagnosticRoute(uid)
    const route = useQuery({
        queryKey: queryKeys.home.diagnosisRoute(uid, selectedRoute),
        queryFn: () => resolveDiagnosisRoute(uid, selectedRoute),
        enabled,
        retry: false,
    })
    const diagnosticRouteId = route.isSuccess ? route.data : undefined
    const measurements = useQuery({
        queryKey: queryKeys.home.measurementDates(uid, diagnosticRouteId, true),
        queryFn: diagnosticRouteId
            ? () => getMeasurementDates(uid, diagnosticRouteId, 1)
            : skipToken,
        enabled,
        retry: false,
    })
    function routeForDiagnosis() {
        if (diagnosticRouteId) return diagnosticRouteId
        if (route.error instanceof DiagnosisRouteMissingError)
            toast.warning('Для агрегата не настроен расчёт диагноза', {
                description: 'Проверьте конфигурацию агрегата и список определяемых состояний.',
            })
        else toast.error('Не удалось загрузить настройки расчёта диагноза')
    }

    function warnMissingMeasurements() {
        toast.warning('Нет подходящих измерений для расчёта диагноза', {
            description: 'Проверьте, что измерения для этого агрегата загружены.',
        })
    }

    function openDiagnosisDate() {
        if (routeForDiagnosis()) setDateOpen(true)
    }

    async function requestDiagnosis(date?: string) {
        const diagnosticRouteId = routeForDiagnosis()
        if (!diagnosticRouteId || pending || launching.current || repeatRequest) return
        launching.current = true
        setChecking(true)
        const {isCurrent, dismiss} = beginDiagnosisPreparation(uid)
        let started = false
        try {
            if (!date) {
                const result = await measurements.refetch()
                if (!isCurrent()) return
                if (!result.isSuccess) {
                    toast.error('Не удалось загрузить даты измерений')
                    return
                }
                if (!result.data.latestCandidateDate) {
                    warnMissingMeasurements()
                    return
                }
                date = result.data.latestCandidateDate
            }
            const request = {diagnosticRouteId, date}
            const [previous] = await diagnosisRepository.getHistory(uid, date, diagnosticRouteId)
            if (!isCurrent()) return
            if (previous) setRepeatRequest({...request, manualSourceRunId: previous.id})
            else {
                mutation.mutate(request)
                started = true
            }
        } catch {
            if (isCurrent()) toast.error('Не удалось проверить, есть ли диагноз за эту дату')
        } finally {
            if (!started) dismiss()
            launching.current = false
            setChecking(false)
        }
    }

    function confirmRepeat() {
        if (!repeatRequest || pending) return
        setRepeatRequest(null)
        mutation.mutate(repeatRequest)
    }

    const manual =
        mutation.error instanceof ManualInputsRequired && mutation.error.uid === uid
            ? mutation.error
            : null
    function confirmManual(manualValues: ManualValue[]) {
        const request = mutation.variables
        if (!manual || !request || 'progressId' in request || pending) return
        mutation.mutate({...request, manualValues})
    }
    const missing =
        mutation.error instanceof MissingProcessorsError && mutation.error.uid === uid
            ? mutation.error
            : null
    function confirmMissing() {
        const request = mutation.variables
        if (!missing || !request || 'progressId' in request || pending) return
        mutation.mutate({
            ...request,
            confirmedMissingProcessors: missing.revision,
            confirmedPreprocessing: missing.requiresPreprocessing,
        })
    }
    return {
        manual,
        cancelManual: mutation.reset,
        confirmManual,
        missing,
        cancelMissing: mutation.reset,
        confirmMissing,
        revision,
        completedRun,
        pending,
        checking,
        route,
        diagnosticRouteId,
        measurements,
        dateOpen,
        setDateOpen,
        openDiagnosisDate,
        repeatRequest,
        setRepeatRequest,
        requestDiagnosis,
        confirmRepeat,
    }
}
