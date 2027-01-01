import {TimeoutError} from '@nats-io/nats-core'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {addDays, formatISO, startOfDay} from 'date-fns'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

import {useDiagnosisArchive, useDiagnosisHistory, type DiagnosisRun} from '@/entities/diagnosis'
import {getDiagnosticRoute, resolveDiagnosisRoute} from '@/entities/route'
import {useSessionStore} from '@/entities/session'
import {ApiResponseError, queryKeys} from '@/shared/api'
import {createUuid} from '@/shared/lib/uuid'

import {prognoseForDate} from '../api/prognosis'
import {useForecastProgress, type ForecastLaunch} from './useForecastProgress'

const getTomorrow = () => startOfDay(addDays(new Date(), 1))
const formatDay = (date: string) => new Date(date).toLocaleDateString('ru-RU')

/** Связывает выбранную дату с запросом прогноза и уведомлениями о результате. */
export function useForecastForDate(uid: number, aggregateName?: string) {
    const queryClient = useQueryClient()
    const [firstAvailableDate, setFirstAvailableDate] = useState(getTomorrow)
    const [date, setDate] = useState(firstAvailableDate)
    const archive = useDiagnosisArchive(uid)
    const selectedRoute = getDiagnosticRoute(uid)
    const route = useQuery({
        queryKey: queryKeys.home.diagnosisRoute(uid, selectedRoute),
        queryFn: () => resolveDiagnosisRoute(uid, selectedRoute),
        enabled: Number.isSafeInteger(uid) && uid > 0,
        retry: false,
    })
    // При смене режима следующий читатель архива появляется только после
    // загрузки маршрута. До ответа продолжаем запрос, затем оставляем подписку.
    useDiagnosisHistory(uid, {
        enabled: aggregateName !== undefined && route.isPending,
        retry: false,
        notifyOnChangeProps: [],
    })
    const diagnosticRouteId = route.isSuccess ? route.data : undefined
    useEffect(() => {
        const timeout = window.setTimeout(
            () => setFirstAvailableDate(getTomorrow()),
            firstAvailableDate.getTime() - Date.now(),
        )
        return () => window.clearTimeout(timeout)
    }, [firstAvailableDate])

    const mutationKey = queryKeys.forecasts.prognoseForDate(uid)
    const filter = {mutationKey, exact: true}
    const progress = useForecastProgress(uid)
    const sessionId = useSessionStore((state) => state.sessionId)
    const current = (id: symbol | null) => useSessionStore.getState().sessionId === id
    const describeRequest = (requestedDate: string) =>
        [aggregateName, formatDay(requestedDate)].filter(Boolean).join(' · ')
    const mutation = useMutation({
        mutationKey,
        retry: false,
        mutationFn: ({key, sessionId}: ForecastLaunch) =>
            prognoseForDate(key.uid, key.diagnosticRouteId, key.date, key.progressId, () =>
                current(sessionId),
            ),
        onSuccess: async (result, {key, sessionId}) => {
            if (!current(sessionId)) return
            if (result.status === 'Unavailable') {
                if (result.result?.dateForecast?.status === 'Cancelled') {
                    toast.info('Прогноз остановлен', {description: describeRequest(key.date)})
                    return
                }
                toast.error(result.comment?.trim() || 'Прогноз на выбранную дату недоступен', {
                    description: describeRequest(key.date),
                })
                return
            }
            if (result.result.dateForecast && result.runId) {
                // Пересчёт может заменить прогноз, сохранив его ID. Старые значения
                // нельзя показывать даже во время повторной загрузки этой записи.
                const history = {queryKey: queryKeys.home.diagnosisHistory(uid)}
                await queryClient.cancelQueries(history)
                if (!current(sessionId)) return
                await Promise.all([
                    queryClient.resetQueries({
                        queryKey: queryKeys.home.diagnosisRun(uid, result.runId),
                    }),
                    queryClient.invalidateQueries(history),
                ])
            }
            if (current(sessionId))
                toast.success(`Прогноз рассчитан на ${formatDay(result.forecastDate)}`, {
                    description: aggregateName,
                })
        },
        onError: (error, {key, sessionId}) => {
            if (!current(sessionId)) return
            const timedOut =
                error instanceof TimeoutError ||
                (error instanceof ApiResponseError && /\bTIMEOUT\b/i.test(error.message))
            toast.error(
                timedOut ? 'Расчётный сервис не ответил вовремя' : 'Не удалось рассчитать прогноз',
                {description: describeRequest(key.date)},
            )
        },
    })

    async function run() {
        if (queryClient.isMutating(filter)) return
        const target = startOfDay(date)
        if (target <= new Date()) {
            toast.warning('Выберите будущую дату для прогноза')
            return
        }
        const loaded = diagnosticRouteId ? null : await route.refetch()
        const routeId = diagnosticRouteId ?? (loaded?.isSuccess ? loaded.data : undefined)
        if (!current(sessionId) || queryClient.isMutating(filter)) return
        if (!routeId) {
            toast.error('Не удалось определить маршрут прогноза')
            return
        }
        mutation.mutate({
            sessionId,
            key: {
                uid,
                diagnosticRouteId: routeId,
                date: formatISO(target),
                progressId: createUuid(),
            },
        })
    }

    async function setActive(record: DiagnosisRun, active: boolean) {
        if (!diagnosticRouteId || record.diagnosticRouteId !== diagnosticRouteId) return
        if (await archive.setActive(record, active)) mutation.reset()
    }

    const result =
        mutation.data?.status === 'Predicted' &&
        mutation.variables?.sessionId === sessionId &&
        mutation.variables.key.diagnosticRouteId === diagnosticRouteId &&
        mutation.variables.key.date === formatISO(startOfDay(date))
            ? mutation.data.result
            : undefined
    return {
        diagnosticRouteId,
        date,
        firstAvailableDate,
        setDate,
        progress,
        pending: !!progress,
        run,
        forecast: result?.prognosis,
        dateForecast: result?.dateForecast,
        resetForecast: mutation.reset,
        setActive,
        updating: archive.pending,
    }
}
