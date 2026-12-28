import {useMemo, useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'

import {filterEntriesForAggregate} from '../utils/aggregate-filter'
import {useOperationsAcousticsSelection} from './useOperationsAcousticsSelection'

/** Ограничивает список текущим агрегатом и сохраняет отметки оставшихся записей. */
export function useCalculationSelection() {
    const {selected} = useEquipmentSelection()
    const uid = selected?.kind === 'unit' ? Number(selected.sourceId) : 0
    const unitId = selected?.unitId
    const allEntries = useOperationsAcousticsSelection((state) => state.entries)
    const setEntries = useOperationsAcousticsSelection((state) => state.setEntries)
    const entries = useMemo(
        () => filterEntriesForAggregate(allEntries, uid, unitId),
        [allEntries, uid, unitId],
    )
    const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set())
    const selectedEntries = entries.filter((entry) => selectedKeys.has(entry.key))
    if (selectedEntries.length !== selectedKeys.size) {
        setSelectedKeys(new Set(selectedEntries.map((entry) => entry.key)))
    }

    function selectAll(checked: boolean) {
        setSelectedKeys(new Set(checked ? entries.map((entry) => entry.key) : []))
    }

    function toggle(key: string, checked: boolean) {
        const next = new Set(selectedKeys)
        if (checked) next.add(key)
        else next.delete(key)
        setSelectedKeys(next)
    }

    function removeSelected() {
        setEntries((current) => current.filter((entry) => !selectedKeys.has(entry.key)))
    }

    function removeOne(key: string) {
        setEntries((current) => current.filter((entry) => entry.key !== key))
    }

    return {
        uid,
        unitId,
        entries,
        selectedKeys,
        selectedEntries,
        allSelected: entries.length > 0 && selectedEntries.length === entries.length,
        selectAll,
        toggle,
        removeSelected,
        removeOne,
    }
}
