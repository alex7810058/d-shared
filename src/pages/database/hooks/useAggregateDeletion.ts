import {useMutation, useQueryClient} from '@tanstack/react-query'

import {useForgetEquipment} from '@/features/equipment-tree'
import {queryKeys} from '@/shared/api'

import {aggregateRepository} from '../api/aggregate-repository'

/** Скрывает агрегат и обновляет общий список после подтверждённой записи. */
export function useAggregateDeletion(id: number, close: () => void) {
    const client = useQueryClient()
    const forget = useForgetEquipment()
    return useMutation({
        mutationKey: queryKeys.database.updateAggregate,
        mutationFn: () => aggregateRepository.remove(id),
        onSuccess: async () => {
            forget(`unit:${id}`, queryKeys.database.aggregate(id))
            client.removeQueries({queryKey: queryKeys.database.aggregateProperties(id)})
            client.removeQueries({queryKey: queryKeys.database.aggregateTemplate(id)})
            client.removeQueries({queryKey: queryKeys.equipment.schemeImages(id)})
            close()
            await client.invalidateQueries({queryKey: queryKeys.equipment.units})
        },
    })
}
