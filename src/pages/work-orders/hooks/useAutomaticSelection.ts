import {useQuery} from '@tanstack/react-query'

import {defaultRepairJobs, useApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {orderApi} from '../api/orders'

/** Загружает предварительный список по порогам текущего пользователя. */
export function useAutomaticSelection(uid: number, runId: number) {
    const user = useSessionStore((s) => s.user?.id)
    const {minPrb, minStrength} = useApplicationSettings(
        user,
        (s) => s.repairJobs ?? defaultRepairJobs,
    )
    const result = useQuery({
        queryKey: queryKeys.orders.preview(uid, runId, minPrb, minStrength),
        queryFn: () => orderApi(uid, runId).preview(minPrb, minStrength),
        retry: false,
        gcTime: 0,
        refetchOnWindowFocus: false,
    })
    const rows = result.data ?? []
    return {result, rows, minPrb, minStrength}
}
