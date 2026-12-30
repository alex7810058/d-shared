import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useRef, useState} from 'react'
import {toast} from 'sonner'

import {getUnitList, queryKeys} from '@/shared/api'

import {
    applyUnitTreeMove,
    previewUnitTreeMove,
    verifyUnitTreeMove,
    type UnitTreeMovePlan,
} from '../api/unit-tree-move'
import type {EquipmentRecord} from '../model/equipment'
import {
    buildUnitTreeMove,
    getUnitMovePreviewLabels,
    type UnitTreeDragSource,
    type UnitTreeDrop,
} from '../utils/unit-tree-move'
import {compareEquipmentOrder, parseEquipmentList} from '../utils/utils'

type PendingMove = {
    plan: UnitTreeMovePlan
    unitName: string
    destinationName: string
    destinationUnits: {id: number; name: string}[]
}

const messages: Record<string, string> = {
    TREE_MOVE_08C05_NEIGHBOR_ORDER_CHANGED:
        'Порядок соседних агрегатов изменился. Повторите перемещение.',
    TREE_MOVE_08C05_MODERN_PLACEMENT_LEVEL_MISMATCH:
        'Агрегат можно перенести только в папку того же уровня.',
    TREE_MOVE_08C05_DESTINATION_MEMBERSHIP_MISMATCH:
        'Состав целевой папки изменился. Повторите перемещение.',
    TREE_MOVE_08C05_SOURCE_MEMBERSHIP_MISMATCH:
        'Состав исходной папки изменился. Повторите перемещение.',
    TREE_MOVE_08C05_INSERTION_ANCHOR_MISMATCH: 'Позиция вставки недоступна. Повторите перемещение.',
    TREE_MOVE_08C_STALE_SNAPSHOT: 'Дерево изменилось после предпросмотра. Повторите перемещение.',
    TREE_MOVE_08C_CONCURRENT_CHANGE: 'Данные изменились во время записи. Дерево обновлено.',
    TREE_MOVE_08C_READBACK_MISMATCH:
        'Сохранённый порядок агрегатов отличается от запрошенного. Дерево обновлено.',
    TREE_MOVE_08C_NO_CHANGE: 'Порядок агрегатов уже сохранён.',
}

function explain(error: unknown, fallback: string) {
    if (!(error instanceof Error)) return fallback
    const codes = error.message.split(', ')
    return codes.every((code) => /^TREE_MOVE_\w+$/.test(code))
        ? codes.map((code) => messages[code] ?? `${fallback} (${code})`).join(' ')
        : fallback
}

/** Управляет предпросмотром, однократным сохранением и проверкой результата перемещения. */
export function useUnitTreeMove() {
    const client = useQueryClient()
    const busy = useRef(false)
    const [pending, setPending] = useState<PendingMove | null>(null)
    const [verification, setVerification] = useState<{
        writeError: unknown
        dismissed: boolean
    } | null>(null)
    const [working, setWorking] = useState(false)
    const write = useMutation({
        mutationKey: queryKeys.equipment.moveUnit,
        mutationFn: applyUnitTreeMove,
        retry: false,
        networkMode: 'always',
    })

    async function preview(source: UnitTreeDragSource, target: UnitTreeDrop) {
        if (busy.current) return
        if (pending) {
            if (verification?.dismissed) setVerification({...verification, dismissed: false})
            return
        }
        busy.current = true
        setWorking(true)
        try {
            const visibleList = client.getQueryData<unknown[]>(queryKeys.equipment.units)
            const list = await client.fetchQuery({
                queryKey: queryKeys.equipment.units,
                queryFn: getUnitList,
                staleTime: 0,
                retry: false,
            })
            const units = parseEquipmentList(list, 'unit')
            const move = buildUnitTreeMove(
                units,
                source,
                target,
                visibleList && parseEquipmentList(visibleList, 'unit').sort(compareEquipmentOrder),
            )
            if (!move) {
                toast.warning('Позиция вставки недоступна. Повторите перемещение.')
                return
            }
            const plan = await previewUnitTreeMove(move)
            const placements = client.getQueryData<EquipmentRecord[]>(
                queryKeys.equipment.placements,
            )
            setPending({
                plan,
                unitName: move.unit.name,
                ...getUnitMovePreviewLabels(
                    units,
                    placements ?? [],
                    plan.request.targetPlacementId,
                    plan.destinationOrder,
                ),
            })
        } catch (error) {
            if (error instanceof Error && error.message.startsWith('TREE_MOVE_')) {
                await Promise.all([
                    client.invalidateQueries({queryKey: queryKeys.equipment.units}),
                    client.invalidateQueries({queryKey: queryKeys.equipment.placements}),
                ])
            }
            toast.warning(explain(error, 'Не удалось подготовить перемещение агрегата.'))
        } finally {
            busy.current = false
            setWorking(false)
        }
    }

    async function saveOrVerify() {
        if (!pending || busy.current) return
        busy.current = true
        setWorking(true)

        let writeError = verification?.writeError
        if (!verification) {
            try {
                await write.mutateAsync(pending.plan)
            } catch (error) {
                writeError = error
            }
        }
        try {
            const [verificationResult, refresh] = await Promise.allSettled([
                verifyUnitTreeMove(pending.plan),
                client.invalidateQueries(
                    {queryKey: queryKeys.equipment.units},
                    {throwOnError: true},
                ),
            ])
            if (verificationResult.status === 'rejected' || refresh.status === 'rejected') {
                throw new Error('Не удалось сверить данные')
            }
            const conflict =
                writeError instanceof Error &&
                /TREE_MOVE_08C_(STALE_SNAPSHOT|CONCURRENT_CHANGE|READBACK_MISMATCH)\b/.test(
                    writeError.message,
                )
            if (verificationResult.value && !conflict)
                toast.success('Порядок агрегатов подтверждён.')
            else
                toast.warning(
                    explain(writeError, 'Получен другой порядок агрегатов. Дерево обновлено.'),
                )
            setPending(null)
            setVerification(null)
        } catch {
            setVerification({writeError, dismissed: false})
            toast.warning('Результат перемещения пока не удалось проверить.')
        } finally {
            busy.current = false
            setWorking(false)
        }
    }

    return {
        preview,
        pending,
        working,
        needsVerification: verification !== null,
        verificationDismissed: verification?.dismissed ?? false,
        saveOrVerify,
        cancel: () => {
            if (busy.current) return
            if (verification) {
                setVerification({...verification, dismissed: true})
                return
            }
            setPending(null)
        },
    }
}
