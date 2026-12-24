import {useQuery} from '@tanstack/react-query'
import {queryKeys} from '@/shared/api'

import {getDspProcessors} from '@/pages/operations/api/processor-repository.ts'

export function useOperationsProcessors() {
    const processorsQuery = useQuery({
        queryKey: queryKeys.operations.processors,
        queryFn: () => getDspProcessors(),
    })
    const processorsList = processorsQuery.data?.processors ?? []
    return {
        processorsQuery,
        processorsList,
    }
}
