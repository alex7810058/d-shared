import {useQuery, useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'

import {loadAggregateScheme, schemeImagesQuery} from '@/entities/aggregate'
import {getUnitList, queryKeys} from '@/shared/api'

/** Загружает текущую схему из общего модуля агрегата с использованием кэша конфигурации. */
export function useDiagnosisScheme(uid: number) {
    const client = useQueryClient()
    const query = useQuery({
        queryKey: queryKeys.home.aggregateScheme(uid),
        queryFn: async () => {
            const rows = await client.query({
                queryKey: queryKeys.equipment.units,
                queryFn: getUnitList,
                staleTime: 'static',
            })
            const images = await client.fetchQuery(schemeImagesQuery(uid))
            return {...(await loadAggregateScheme(uid, rows, images)), configurationRows: rows}
        },
        retry: false,
    })
    function pointForParameters(id: string) {
        const point = query.isSuccess
            ? query.data.fulcrums.find((item) => item.id === id)
            : undefined
        if (!point) toast.error('Не удалось проверить номер опоры. Обновите схему.')
        return point
    }
    return {query, pointForParameters}
}
