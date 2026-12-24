import { create } from 'zustand'

interface OperationsTabState {
    tab: string
    select: (tab: string) => void
}

export const useOperationsTab = create<OperationsTabState>((set) => ({
    tab: 'acoustics',
    select: (tab) => set({ tab })
}))
