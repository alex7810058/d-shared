import type {Dispatch, SetStateAction} from 'react'
import {create} from 'zustand'

import type {SpectraEntry} from '@/features/measurement-selection'

interface OperationsAcousticsSelectionState {
    entries: SpectraEntry[]
    setEntries: Dispatch<SetStateAction<SpectraEntry[]>>
    selectedAssemblyId: number | null
    expectedRevision: number | null
    setSelectedAssembly: (assemblyId: number | null, revision: number | null) => void
}

/** Хранит выбранные на вкладке «Акустики» данные и выбранную сборку для расчётов. */
export const useOperationsAcousticsSelection = create<OperationsAcousticsSelectionState>(
    (set) => ({
        entries: [],
        setEntries: (update) =>
            set((state) => ({
                entries: typeof update === 'function' ? update(state.entries) : update,
            })),
        selectedAssemblyId: null,
        expectedRevision: null,
        setSelectedAssembly: (assemblyId, revision) =>
            set({selectedAssemblyId: assemblyId, expectedRevision: revision}),
    }),
)
