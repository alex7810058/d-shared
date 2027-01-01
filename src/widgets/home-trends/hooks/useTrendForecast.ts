import {useMutation} from '@tanstack/react-query'
import {useEffect, useMemo} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {forecastTrends} from '../api/trend-forecast'
import {forecastSelection} from '../utils/forecast-availability'
import type {TrendSeries} from '../utils/trends'

/** Запрашивает прогноз только для текущего выбора и только после включения на графике. */
export function useTrendForecast(
    uid: number,
    series: TrendSeries[],
    enabled: boolean,
    days: number,
) {
    const {rows: eligible, reason} = useMemo(() => forecastSelection(series, days), [series, days])
    const {mutate, reset, variables, data, error, isPending} = useMutation({
        mutationKey: queryKeys.forecasts.trend(uid),
        mutationFn: ({
            rows,
            signal,
            interval,
        }: {
            rows: TrendSeries[]
            signal: AbortSignal
            interval: number
        }) => forecastTrends(uid, rows, interval, signal),
        // Уже построенные линии остаются у графика. Старые выборки могут содержать тысячи точек.
        gcTime: 1000,
        retry: false,
    })
    useEffect(() => {
        if (!enabled || !eligible.length) {
            reset()
            return
        }
        const controller = new AbortController()
        mutate({rows: eligible, signal: controller.signal, interval: days})
        return () => controller.abort()
    }, [enabled, eligible, days, mutate, reset])
    const current = enabled && variables?.rows === eligible && variables.interval === days
    useEffect(() => {
        if (current && error) toast.error(error.message || 'Не удалось рассчитать прогноз тренда')
    }, [current, error])
    return {
        disabledReason: eligible.length ? '' : reason,
        forecasts: current ? data : undefined,
        pending: current && isPending,
    }
}
