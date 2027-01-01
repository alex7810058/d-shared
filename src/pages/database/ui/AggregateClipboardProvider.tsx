import type {ReactNode} from 'react'

import {TreeClipboardContext} from '@/features/equipment-tree'

import {useAggregateClipboardState} from '../hooks/useAggregateClipboardState'

export function AggregateClipboardProvider({children}: {children: ReactNode}) {
    const value = useAggregateClipboardState()
    return <TreeClipboardContext.Provider value={value}>{children}</TreeClipboardContext.Provider>
}
