import {useQuery} from '@tanstack/react-query'
import {useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'
import {queryKeys} from '@/shared/api'

import {getRepairList, type RepairTarget} from '../api/repair-list'

/** Сохраняет номер диагноза, пока дерево переходит от списка к выбранному агрегату. */
export function useRepairTarget(nodeId?: string, unitId?: number) {
    const [target, setTarget] = useState<RepairTarget & {nodeId?: string}>()
    if (target && target.nodeId !== nodeId) {
        setTarget(target.uid === unitId ? {...target, nodeId} : undefined)
    }
    return {
        target,
        onOpen: ({date, uid, runId}: RepairTarget) => setTarget({date, uid, runId, nodeId}),
    }
}

/** Связывает строки списка ремонта с агрегатами в дереве оборудования. */
export function useRepairList(placementId: number, onOpen?: (item: RepairTarget) => void) {
    const {records, select} = useEquipmentSelection()
    const query = useQuery({
        queryKey: queryKeys.orders.repairList(placementId),
        queryFn: ({signal}) => getRepairList(placementId, signal),
        staleTime: 0,
        retry: false,
    })
    const unitIds = new Map(
        records.filter((row) => row.kind === 'unit').map((row) => [Number(row.sourceId), row.id]),
    )
    function open(id: string, item: RepairTarget) {
        select(id)
        onOpen?.(item)
    }
    return {query, unitIds, open}
}
