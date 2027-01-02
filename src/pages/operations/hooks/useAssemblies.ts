import {useQuery} from '@tanstack/react-query'

import {useSessionStore} from '@/entities/session'

import {assemblyRepository} from '../api/assembly-repository'
import {operationsQueryKeys} from '../api/operations-query-keys'

/** Общий хук списка сборок; используется на вкладках «Расчёты» и «Обработчики». */
export function useAssemblies() {
    const userId = useSessionStore((state) => state.user?.id)
    return useQuery({
        queryKey: operationsQueryKeys.assemblies(userId),
        queryFn: () => assemblyRepository.getDspAssemblies().then((res) => res.assemblies),
    })
}
