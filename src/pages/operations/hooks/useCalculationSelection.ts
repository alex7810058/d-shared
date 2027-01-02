import {useEffect, useMemo, useState} from 'react'

import {useEquipmentSelection} from '@/features/equipment-tree'

import {resolveCanonicalEntries} from '../model/canonical-acoustics'
import {filterEntriesForAggregate, parseAggregateUid} from '../utils/aggregate-filter'
import {useCanonicalAcoustics} from './useCanonicalAcoustics'
import {useOperationsAcousticsSelection} from './useOperationsAcousticsSelection'

/** Ограничивает список текущим агрегатом и сохраняет отметки оставшихся записей. */
export function useCalculationSelection() {
    const {selected} = useEquipmentSelection()
    const uid = selected?.kind === 'unit' ? parseAggregateUid(selected.sourceId) : 0
    const unitId = selected?.kind === 'unit' ? selected.unitId : undefined
    const allEntries = useOperationsAcousticsSelection((state) => state.entries)
    const setEntries = useOperationsAcousticsSelection((state) => state.setEntries)
    const canonical = useCanonicalAcoustics(uid, selected?.name ?? '')
    const aggregateEntries = useMemo(
        () => filterEntriesForAggregate(allEntries, uid),
        [allEntries, uid],
    )
    const entries = useMemo(
        () => resolveCanonicalEntries(aggregateEntries, canonical.entries),
        [aggregateEntries, canonical.entries],
    )
    const entryKeys = useMemo(() => new Set(entries.map((entry) => entry.key)), [entries])
    const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set())

    useEffect(() => {
        setSelectedKeys((current) => {
            const next = new Set([...current].filter((key) => entryKeys.has(key)))
            return next.size === current.size ? current : next
        })
    }, [entryKeys])

    const selectedEntries = entries.filter((entry) => selectedKeys.has(entry.key))

    function selectAll(checked: boolean) {
        setSelectedKeys(new Set(checked ? entries.map((entry) => entry.key) : []))
    }

    function toggle(key: string, checked: boolean) {
        setSelectedKeys((current) => {
            const next = new Set(current)
            if (checked) next.add(key)
            else next.delete(key)
            return next
        })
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
        canonical,
        aggregateEntries,
        entries,
        selectedKeys,
        selectedEntries,
        allSelected:
            entries.length > 0 &&
            selectedEntries.length === entries.length &&
            selectedKeys.size === entries.length,
        selectAll,
        toggle,
        removeSelected,
        removeOne,
    }
}
