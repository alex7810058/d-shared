import {useQuery} from '@tanstack/react-query'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {repairWorkRepository} from '../api/repair-work-repository'

/** Проверяет поддержку сохранения по коду и удаления независимо друг от друга. */
export function useRepairWorkCapabilities(enabled: boolean) {
    const userId = useSessionStore((state) => state.user?.id ?? null)
    const {data, isError} = useQuery({
        queryKey: queryKeys.catalogs.repairWorkCapabilities(userId),
        queryFn: repairWorkRepository.capabilities,
        enabled,
        retry: false,
    })
    return enabled && !isError ? data : undefined
}
