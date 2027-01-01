import {useQuery} from '@tanstack/react-query'
import {useEffect} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {getTrendDefects, getTrendHistory} from '../api/trends-repository'
import {trendPeriod} from '../utils/trends'

/** Загружает историю диагнозов или состояний для выбранной группы и периода. */
export function useTrendsData(uid: number, start: Date | null, end: Date | null, group: string) {
    const {from, till, valid} = trendPeriod(start, end)
    const history = useQuery({
        queryKey: queryKeys.home.trendHistory(uid, from, till),
        queryFn: ({signal}) => getTrendHistory(uid, from, till, signal),
        enabled: valid && group !== 'Дефекты',
        retry: false,
    })
    const defects = useQuery({
        queryKey: queryKeys.home.trendDefects(uid, from, till),
        queryFn: ({signal}) => getTrendDefects(uid, from, till, signal),
        enabled: valid && group === 'Дефекты',
        retry: false,
    })
    const query = group === 'Дефекты' ? defects : history
    useEffect(() => {
        if (query.isError) toast.error('Не удалось загрузить историю диагнозов')
    }, [query.isError])
    return {from, till, valid, query, history: history.data, defects: defects.data}
}
