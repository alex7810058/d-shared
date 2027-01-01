import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect} from 'react'

import {queryKeys} from '@/shared/api'

import {diagnosisRepository} from '../api/diagnosis-repository'

type HistoryOptions = {
    enabled?: boolean
    notifyOnChangeProps?: []
    retry?: false
    refetchOnMount?: 'always'
    staleTime?: number
}

/** Дочитывает архив, пока он нужен хотя бы одной вкладке или сравнению. */
export function useDiagnosisHistory(uid: number, options: HistoryOptions = {}) {
    const client = useQueryClient()
    const {enabled = true} = options
    const history = useQuery({
        queryKey: queryKeys.home.diagnosisHistory(uid),
        queryFn:
            Number.isSafeInteger(uid) && uid > 0
                ? ({signal}) => diagnosisRepository.getHistory(uid, undefined, undefined, signal)
                : skipToken,
        ...options,
    })
    useEffect(() => {
        if (!enabled) return
        return () => {
            // Закрытое сравнение остаётся подписанным. Даём новой вкладке
            // подключиться к текущему запросу до проверки его активности.
            queueMicrotask(() => {
                void client.cancelQueries({
                    queryKey: queryKeys.home.diagnosisHistory(uid),
                    exact: true,
                    type: 'inactive',
                })
            })
        }
    }, [client, enabled, uid])
    return history
}
