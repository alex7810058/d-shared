import {useCallback, type Dispatch, type SetStateAction} from 'react'
import {create} from 'zustand'

import {useEquipmentSelection} from '@/features/equipment-tree'
import {useSessionStore} from '@/entities/session'

import type {OperationsSpectraEntry} from '../model/canonical-acoustics'

type EntriesBySession = Map<symbol | null, Map<string, OperationsSpectraEntry[]>>

interface OperationsAcousticsSelectionStore {
    entriesBySession: EntriesBySession
    setEntries: (
        sessionId: symbol | null,
        aggregateKey: string,
        update: SetStateAction<OperationsSpectraEntry[]>,
    ) => void
}

interface OperationsAcousticsSelection {
    entries: OperationsSpectraEntry[]
    setEntries: Dispatch<SetStateAction<OperationsSpectraEntry[]>>
}

const emptyEntries: OperationsSpectraEntry[] = []

const useSelectionStore = create<OperationsAcousticsSelectionStore>((set) => ({
    entriesBySession: new Map(),
    setEntries: (sessionId, aggregateKey, update) =>
        set((state) => {
            const sessionEntries = new Map<string, OperationsSpectraEntry[]>(
                state.entriesBySession.get(sessionId) ?? [],
            )
            const current = sessionEntries.get(aggregateKey) ?? emptyEntries
            sessionEntries.set(aggregateKey, typeof update === 'function' ? update(current) : update)
            const entriesBySession = new Map(state.entriesBySession)
            entriesBySession.set(sessionId, sessionEntries)
            return {entriesBySession}
        }),
}))

/** Хранит выбранные записи отдельно для каждой сессии и aggregate. */
export function useOperationsAcousticsSelection<T>(
    selector: (state: OperationsAcousticsSelection) => T,
): T {
    const {selected} = useEquipmentSelection()
    const sessionId = useSessionStore((state) => state.sessionId)
    const userId = useSessionStore((state) => state.user?.id)
    const aggregateKey = `${userId ?? 'anonymous'}:${selected?.kind ?? 'none'}:${
        selected?.sourceId ?? ''
    }:${selected?.unitId ?? ''}`
    const entries = useSelectionStore(
        (state) => state.entriesBySession.get(sessionId)?.get(aggregateKey) ?? emptyEntries,
    )
    const setEntries = useCallback(
        (update: SetStateAction<OperationsSpectraEntry[]>) => {
            useSelectionStore.getState().setEntries(sessionId, aggregateKey, update)
        },
        [aggregateKey, sessionId],
    )
    return selector({entries, setEntries})
}
