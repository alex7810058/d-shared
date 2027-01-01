import {useEffect, useEffectEvent} from 'react'
import {toast} from 'sonner'

import {isEtalonNodeId} from '@/entities/etalon'
import {useForgetEquipment} from '@/features/equipment-tree'

import {useAggregateEditorActivity} from '../model/editor-activity'

/** Обрабатывает старую ссылку из истории или профиля, сохраняя начатые правки. */
export function useUnavailableSelection(nodeId: string, unavailable: boolean) {
    const {protected: guarded} = useAggregateEditorActivity()
    const forget = useForgetEquipment()
    const clear = useEffectEvent(() => forget(nodeId))
    useEffect(() => {
        if (!unavailable) return
        if (!guarded) {
            clear()
            return
        }
        const name = isEtalonNodeId(nodeId) ? 'Эталон' : 'Агрегат'
        toast.error(`${name} удалён или недоступен. Правки остались в редакторе.`)
    }, [unavailable, guarded, nodeId])
}
