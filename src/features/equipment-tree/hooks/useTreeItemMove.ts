import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useRef} from 'react'
import {toast} from 'sonner'

import {etalonNodeId} from '@/entities/etalon'
import {queryKeys} from '@/shared/api'

import {equipmentRepository} from '../api/equipment-repository'
import {standardsRepository} from '../api/standards-repository'
import {moveTreeItem} from '../api/tree-item-move'
import type {EquipmentRecord, EquipmentTreeTab} from '../model/equipment'
import {
    buildTreeItemMove,
    treeItemOrderMatches,
    type TreeItemMove,
    type TreeItemMovePlan,
} from '../utils/tree-item-move'

const failures: Record<string, string> = {
    TREE_ITEM_MOVE_STALE: 'Дерево изменилось. Проверьте порядок и повторите перемещение.',
    TREE_ITEM_MOVE_INVALID: 'Перемещение в указанное место недоступно.',
    TREE_ITEM_MOVE_READBACK: 'Сервер отменил перемещение при проверке порядка.',
    TREE_ITEM_REPLY_MISMATCH: 'Ответ сервера отличается от запроса. Проверьте порядок в дереве.',
}

/** Перемещает папку или эталон. После любого ответа перечитывает дерево без повтора записи. */
export function useTreeItemMove(records: EquipmentRecord[], tab: EquipmentTreeTab) {
    const client = useQueryClient()
    const busy = useRef(false)

    async function refresh({request}: TreeItemMovePlan) {
        if (request.kind === 'placement') {
            const queryKey = queryKeys.equipment.placements
            await client.cancelQueries({queryKey})
            return client.fetchQuery({
                queryKey,
                queryFn: equipmentRepository.getPlacements,
                retry: false,
                staleTime: 0,
            })
        }
        const queryKey = queryKeys.equipment.standards
        await client.cancelQueries({queryKey})
        if (request.kind === 'etalon') {
            void client.invalidateQueries({queryKey: queryKeys.etalons})
            void client.invalidateQueries({
                queryKey: queryKeys.database.standard(etalonNodeId(request.id)),
            })
        }
        const result = await client.fetchQuery({
            queryKey,
            queryFn: standardsRepository.getRecords,
            retry: false,
            staleTime: 0,
        })
        return result.partial ? null : result.records
    }

    const mutation = useMutation({
        mutationKey: queryKeys.equipment.moveTreeItem,
        retry: false,
        networkMode: 'always',
        async mutationFn(plan: TreeItemMovePlan) {
            let reason: string | undefined
            try {
                await moveTreeItem(plan)
            } catch (error) {
                if (error instanceof Error && Object.hasOwn(failures, error.message))
                    reason = failures[error.message]
            }
            const saved = await refresh(plan)
            if (reason) toast.warning(reason)
            else if (saved && treeItemOrderMatches(saved, plan))
                toast.success('Порядок в дереве подтверждён.')
            else toast.warning('Не удалось подтвердить перемещение. Проверьте порядок в дереве.')
        },
        onError: () => {
            toast.warning('Не удалось перечитать дерево после перемещения.')
        },
        onSettled: () => {
            busy.current = false
        },
    })

    const move: TreeItemMove = (source, target) => {
        if (busy.current) return
        const plan = buildTreeItemMove(records, tab, source, target)
        if (!plan) return
        busy.current = true
        mutation.mutate(plan)
    }
    return {move, working: mutation.isPending}
}
