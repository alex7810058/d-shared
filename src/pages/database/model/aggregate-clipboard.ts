import {useContext} from 'react'

import {TreeClipboardContext} from '@/features/equipment-tree'

/** Предоставляет общий буфер агрегата для действий дерева. */
export function useAggregateClipboard() {
    const value = useContext(TreeClipboardContext)
    if (!value) throw Error('Буфер агрегата недоступен')
    return value
}
