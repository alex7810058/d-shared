import {useQuery} from '@tanstack/react-query'
import {useEffect} from 'react'
import {toast} from 'sonner'

import {
    getAnalyzerSelectionRegistry,
    analyzerSelectionQueryKey,
    useActiveAnalyzer,
} from '@/features/active-analyzer'

/** Сверяет выбранный в «Приёме данных» прибор с реестром анализаторов. */
export function useRouteAnalyzer() {
    const [analyzer] = useActiveAnalyzer()
    const hasAnalyzer = !!analyzer
    const {data, isError, isSuccess, isFetching, refetch} = useQuery({
        queryKey: analyzerSelectionQueryKey(analyzer),
        queryFn: () => getAnalyzerSelectionRegistry(analyzer),
        enabled: hasAnalyzer,
        retry: false,
    })
    useEffect(() => {
        if (hasAnalyzer && isError)
            toast.error('Не удалось загрузить реестр приборов', {
                id: 'analyzer-registry',
                action: {label: 'Повторить', onClick: () => void refetch()},
            })
    }, [hasAnalyzer, isError, refetch])

    const registered = data?.find(({id}) => id === analyzer?.id)
    const registryConfirmed = isSuccess && !isFetching
    return {
        analyzer: registered ?? (registryConfirmed ? null : analyzer),
        registered: registryConfirmed ? registered : undefined,
    }
}
