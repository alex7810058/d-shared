import {useMemo, useState, type Dispatch, type SetStateAction} from 'react'

import {useSpectraSelection} from '@/features/measurement-selection/hooks/useSpectraSelection'

import type {OperationsSpectraEntry} from '../model/canonical-acoustics'
import {getCompatibleAcousticAdditions} from '../utils/acoustic-view-set.ts'

/** Управляет набором просмотра и выделением записей текущего агрегата. */
export function useOperationsSpectraViewSet(
    uid: number,
    allEntries: OperationsSpectraEntry[],
    setEntries: Dispatch<SetStateAction<OperationsSpectraEntry[]>>,
    selected: OperationsSpectraEntry[],
) {
    const entries = useMemo(
        () => allEntries.filter((entry) => entry.uid === uid),
        [allEntries, uid],
    )
    const [viewedKey, selectViewedEntry] = useState<string>()
    const selection = useSpectraSelection(entries.map(({key}) => key))
    const viewedEntry =
        entries.find(({key}) => key === viewedKey) ??
        entries.find(({key}) => key === selection.active && selection.keys.has(key)) ??
        entries.find(({key}) => selection.keys.has(key)) ??
        entries[0]
    const canAdd = getCompatibleAcousticAdditions(entries, selected).length > 0

    function addEntries(candidates: OperationsSpectraEntry[]) {
        setEntries((current) => {
            const chosen = current.filter((entry) => entry.uid === uid)
            const additions = getCompatibleAcousticAdditions(chosen, candidates)
            return additions.length > 0 ? [...current, ...additions] : current
        })
    }

    function removeSelected() {
        if (viewedKey && selection.keys.has(viewedKey)) selectViewedEntry(undefined)
        setEntries((current) => current.filter(({key}) => !selection.keys.has(key)))
        selection.clear()
    }

    function removeAll() {
        selectViewedEntry(undefined)
        setEntries((current) => current.filter((entry) => entry.uid !== uid))
        selection.clear()
    }

    function removeEntry(key: string) {
        if (viewedKey === key) selectViewedEntry(undefined)
        setEntries((current) => current.filter((entry) => entry.key !== key))
    }

    return {
        entries,
        selection: {
            ...selection,
            select: (...args: Parameters<typeof selection.select>) => {
                selectViewedEntry(undefined)
                selection.select(...args)
            },
            reset: () => {
                selectViewedEntry(undefined)
                selection.reset()
            },
        },
        viewedEntry,
        selectViewedEntry,
        canAdd,
        addSelected: () => addEntries(selected),
        addEntries,
        removeSelected,
        removeAll,
        removeEntry,
    }
}
