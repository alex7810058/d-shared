import {useQuery} from '@tanstack/react-query'
import {queryKeys} from '@/shared/api'

import {assemblyRepository} from '@/pages/operations/api/assembly-repository'

/** Общий хук списка сборок; используется на вкладках «Расчёты» и «Обработчики». */
export function useAssemblies() {
    return useQuery({
        queryKey: queryKeys.operations.assemblies,
        queryFn: () => assemblyRepository.getDspAssemblies().then((res) => res.assemblies),
    })
}
