import {useMemo, useState} from 'react'

import type {CatalogItem} from '@/entities/catalog'
import {repairNodeId, type CatalogNode} from '@/features/catalog-tree'
import {nextRepairWork, type RepairWorkCreation} from '@/features/repair-work-editor'

import {appendRepairCodes, repairSelectionTree, toggleRepairBranch} from '../model/repair-selection'
import type {DefectRepairWorks} from './useDefectRepairWorks'

/** Ведёт отметки дерева отдельно от выделенной строки и сохранённых назначений. */
export function useRepairPicker(catalog: DefectRepairWorks, codes: string[]) {
    const {items: repairs, creation, editableCatalogId} = catalog
    const [marked, setMarked] = useState(new Set<number>())
    const [selected, setSelected] = useState<string>()
    const [search, setSearch] = useState('')
    const [draft, setDraft] = useState<RepairWorkCreation | {item: CatalogItem}>()
    const nodes = useMemo(() => repairSelectionTree(repairs), [repairs])
    const item = selected
        ? repairs.find(
              (work) =>
                  work.ciid === selected?.split('#')[0] && repairNodeId(work, repairs) === selected,
          )
        : undefined
    const editable = item && item.catalog_id === editableCatalogId ? item : undefined
    const activeCreation =
        draft && 'root' in draft && draft.root.id === creation?.root.id ? creation : undefined
    const result = useMemo(
        () => appendRepairCodes(repairs, codes, marked, nodes),
        [repairs, codes, marked, nodes],
    )
    const [collapsed, setCollapsed] = useState(new Set<string>())
    function toggleCollapsed(id: string) {
        setCollapsed((previous) => {
            const next = new Set(previous)
            if (!next.delete(id)) next.add(id)
            return next
        })
    }

    function reveal(code?: string) {
        if (code)
            setCollapsed((prev) => new Set([...prev].filter((id) => !code.startsWith(id + '.'))))
        setSearch('')
        setSelected(code)
    }

    function toggle(node: CatalogNode, checked: boolean) {
        setSelected(node.id)
        setMarked((previous) => toggleRepairBranch(previous, node, checked, repairs))
    }
    function afterDelete(removed: CatalogItem, works: CatalogItem[]) {
        setMarked((prev) => {
            const next = new Set(prev)
            for (const work of works) next.delete(work.id)
            return next
        })
        reveal(nextRepairWork(nodes, removed.ciid ?? '')?.id)
    }
    function afterSave(saved: CatalogItem) {
        // Черновик назначает код. При переносе строки её новый код не назначается автоматически.
        setMarked((previous) => {
            const next = new Set(previous)
            if (repairs.some((row) => row.ciid === saved.ciid && previous.has(row.id)))
                next.add(saved.id)
            else next.delete(saved.id)
            return next
        })
        setDraft(undefined)
        reveal(repairNodeId(saved, repairs))
    }
    function filter(value: string) {
        setSearch(value)
        setSelected(undefined)
    }
    return {
        search,
        filter,
        draft,
        setDraft,
        editable,
        activeCreation,
        afterDelete,
        afterSave,
        result,
        tree: {
            nodes,
            query: search.trim().toLocaleLowerCase('ru'),
            selected,
            marked,
            collapsed,
            onExpand: toggleCollapsed,
            onSelect: setSelected,
            onToggle: toggle,
        },
    }
}
