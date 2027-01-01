import {useQuery} from '@tanstack/react-query'
import {useEffect, useMemo} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {getTrendLimits} from '../api/trend-limits'
import type {TrendSeries} from '../utils/trends'

/** Для смешанной истории и неоднозначных единиц не подставляет уставку другого ряда. */
export function useTrendLimits(
    uid: number,
    defects: boolean,
    history: Array<{diagnosticRouteId?: number | null}> | undefined,
    series: TrendSeries[],
) {
    const first = history?.[0]?.diagnosticRouteId
    const routeId =
        !defects && first && history?.every((row) => row.diagnosticRouteId === first)
            ? first
            : undefined
    const {data, error, isFetching} = useQuery({
        queryKey: queryKeys.home.trendLimits(uid, routeId),
        queryFn: () => getTrendLimits(uid, routeId),
        enabled: series.length > 0 && (defects || routeId !== undefined),
        // При возвращении из диагноза текущие уставки могли измениться.
        staleTime: 0,
        gcTime: 0,
        retry: false,
    })
    useEffect(() => {
        if (error) toast.error('Не удалось получить верхние уставки тренда')
    }, [error])
    return useMemo(
        () =>
            data && !error && !isFetching
                ? series.map((row) => ({
                      ...row,
                      upperLimit: defects ? data.strength : data.values.get(row.key),
                  }))
                : series,
        [data, error, isFetching, defects, series],
    )
}
