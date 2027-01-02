import {useQuery} from '@tanstack/react-query'

import {useSessionStore} from '@/entities/session'

import {getDspProcessors} from '../api/processor-repository'
import {operationsQueryKeys} from '../api/operations-query-keys'

export function useOperationsProcessors() {
    const userId = useSessionStore((state) => state.user?.id)
    const processorsQuery = useQuery({
        queryKey: operationsQueryKeys.processors(userId),
        queryFn: () => getDspProcessors(),
    })
    const processorsList = processorsQuery.data?.processors ?? []
    return {
        processorsQuery,
        processorsList,
    }
}
