import {useQueryClient, type QueryKey} from '@tanstack/react-query'
import {useContext} from 'react'

import {EquipmentTreeContext} from '../model/context'

/** Возвращает общее состояние дерева внутри рабочего пространства. */
export function useEquipmentTreeContext() {
    const tree = useContext(EquipmentTreeContext)
    if (!tree) throw new Error('Дерево оборудования требует EquipmentTreeProvider')
    return tree
}

/** Снимает выбор удалённого узла или его потомка в открытом дереве. */
export function useForgetEquipment() {
    const tree = useContext(EquipmentTreeContext)
    const client = useQueryClient()
    return (id: string, queryKey?: QueryKey) => {
        tree?.forget(id)
        if (!queryKey) return
        const cache = client.getQueryCache()
        const query = cache.find({queryKey})
        if (!query?.isActive()) {
            client.removeQueries({queryKey})
            return
        }
        // До завершения перехода редактор ещё подписан. Немедленная очистка
        // заставила бы его снова запросить уже удалённую карточку.
        const unsubscribe = cache.subscribe((event) => {
            if (event.query !== query) return
            if (event.type === 'removed') unsubscribe()
            if (event.type === 'observerRemoved' && !query.isActive()) {
                unsubscribe()
                client.removeQueries({queryKey})
            }
        })
    }
}

/** Возвращает выбранный узел, путь к нему и вкладку для потребляющей страницы. */
export function useEquipmentSelection() {
    const {selected, selectedPath, tab, select, records, state} = useEquipmentTreeContext()
    return {selected, selectedPath, tab, select, records, state}
}
