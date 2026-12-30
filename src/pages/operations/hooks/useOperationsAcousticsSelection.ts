import type {Dispatch, SetStateAction} from 'react'
import {create} from 'zustand'

import type {OperationsSpectraEntry} from '../model/canonical-acoustics'

interface OperationsAcousticsSelectionState {
    entries: OperationsSpectraEntry[]
    setEntries: Dispatch<SetStateAction<OperationsSpectraEntry[]>>
    selectedAssemblyId: number | null
    expectedRevision: number | null
    setSelectedAssembly: (assemblyId: number | null, revision: number | null) => void
}

/** Хранит выбранные на вкладке «Акустики» данные и выбранную сборку для расчётов. */
export const useOperationsAcousticsSelection = create<OperationsAcousticsSelectionState>((set) => ({
    entries: [],
    setEntries: (update) =>
        set((state) => ({
            entries: typeof update === 'function' ? update(state.entries) : update,
        })),
    selectedAssemblyId: null,
    expectedRevision: null,
    setSelectedAssembly: (assemblyId, revision) =>
        set({selectedAssemblyId: assemblyId, expectedRevision: revision}),
}))
