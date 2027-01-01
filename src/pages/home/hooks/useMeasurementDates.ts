import {useInfiniteQuery} from '@tanstack/react-query'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {getMeasurementDates} from '../api/measurement-dates-repository'

/** Загружает даты для открытого окна и запрашивает следующие страницы. */
export function useMeasurementDates(uid: number, diagnosticRouteId: number, open: boolean) {
    const dates = useInfiniteQuery({
        queryKey: queryKeys.home.measurementDates(uid, diagnosticRouteId, false),
        queryFn: ({pageParam}) => getMeasurementDates(uid, diagnosticRouteId, 30, pageParam),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (page) => page.nextBefore,
        enabled: open,
        retry: false,
    })
    const items = dates.data?.pages.flatMap((page) => page.dates) ?? []

    async function loadMore() {
        const result = await dates.fetchNextPage()
        if (result.isFetchNextPageError) toast.error('Не удалось загрузить следующую страницу дат')
    }

    return {dates, items, loadMore}
}
