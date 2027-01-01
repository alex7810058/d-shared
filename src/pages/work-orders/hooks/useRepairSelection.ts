import {useMemo, useState} from 'react'

import {buildRepairWorksTree, useElementCatalog, type CatalogNode} from '@/features/catalog-tree'
import {branchWorks} from '@/features/defect-catalog'

import type {Work} from '../api/orders'
import {selectedWorks} from '../utils/utils'

/** Ведёт поиск, отметки и раскрытие ветвей справочника в наряде. */
export function useRepairSelection(original: Work[]) {
    const {items, loading, error, retry} = useElementCatalog('repair_task')
    const [marked, mark] = useState(new Set<number>())
    const [collapsed, fold] = useState(new Set<string>())
    const [selected, select] = useState<string>()
    const [query, filter] = useState('')
    const nodes = useMemo(() => buildRepairWorksTree([], items).nodes, [items])
    const additions = selectedWorks(items, marked, original)
    function onExpand(id: string) {
        fold((previous) => {
            const next = new Set(previous)
            if (!next.delete(id)) next.add(id)
            return next
        })
    }
    function onToggle(node: CatalogNode, checked: boolean) {
        mark((previous) => {
            const next = new Set(previous)
            for (const row of branchWorks(node)) {
                if (checked) next.add(row.id)
                else next.delete(row.id)
            }
            return next
        })
    }
    return {
        loading,
        error,
        retry,
        query,
        filter,
        additions,
        tree: {
            nodes,
            query: query.trim().toLocaleLowerCase('ru'),
            selected,
            marked,
            collapsed,
            onSelect: select,
            onExpand,
            onToggle,
        },
    }
}
