import {useQuery} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

import {getEquipmentDiagnosticLevels} from '../api/equipment-repository'

/** Загружает уровни диагностики для отображаемой строки рабочего агрегата. */
export function useEquipmentDiagnosticLevels(sourceId: string) {
    const uid = /^\d+$/.test(sourceId) ? Number(sourceId) : 0
    const enabled = Number.isInteger(uid) && uid > 0 && uid <= 2147483647
    const {data, isError} = useQuery({
        queryKey: queryKeys.equipment.legacyTreeState(uid),
        queryFn: ({client}) => getEquipmentDiagnosticLevels(uid, client),
        enabled,
        retry: false,
    })
    return !enabled || isError ? null : data
}
