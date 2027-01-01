import {useQuery} from '@tanstack/react-query'
import {useMemo} from 'react'

import {getUnitList, queryKeys} from '@/shared/api'

import {machineSuggestions, type StandardIdentity} from './suggestions'

/** Собирает подсказки из уже загруженного дерева, исключая открытую запись. */
export function useMachineSuggestions(recordId?: number, standards?: StandardIdentity[]) {
    const units = useQuery({
        queryKey: queryKeys.equipment.units,
        queryFn: getUnitList,
        enabled: false,
    })
    return useMemo(
        () => machineSuggestions(units.data ?? [], recordId, standards),
        [recordId, standards, units.data],
    )
}
