import {useQueryClient} from '@tanstack/react-query'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import type {getReportCatalog, ReportProfile} from '../api/report-catalog'

type Catalog = Awaited<ReturnType<typeof getReportCatalog>>

/** Обновляет каталог оператора и списки назначений после создания или удаления формы. */
export function useReportCache() {
    const client = useQueryClient()
    const userId = useSessionStore((state) => state.user?.id)
    const key = queryKeys.reportCatalog(userId)
    return async (id: number, created?: ReportProfile) => {
        await client.cancelQueries({queryKey: key})
        client.setQueryData<Catalog>(key, (old) => {
            if (!old) return old
            const items = old.items.filter((item) => item.id !== id)
            if (created) items.push(created)
            return {...old, items}
        })
        for (const queryKey of [
            key,
            queryKeys.etalons,
            queryKeys.equipment.standards,
            queryKeys.database.aggregatePropertiesRoot,
            queryKeys.database.standardsRoot,
        ]) {
            void client.invalidateQueries({queryKey})
        }
    }
}
