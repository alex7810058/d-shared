import {createContext, useCallback, useContext, useMemo, useState, type ReactNode} from 'react'

import {ConfigurationDraftProvider} from '@/entities/machine-properties'

type EtalonUpdateStatus = 'writing' | 'reading' | 'read-required' | 'ready'
type EtalonEditorState = {
    status: EtalonUpdateStatus
    revision: number
    verify?: () => Promise<boolean>
}

const Activity = createContext({
    protected: false,
    propertiesLocked: false,
    setPropertiesLocked: (_value: boolean) => {},
    setProtected: (_value: boolean) => {},
    etalonUpdates: {} as Record<number, EtalonEditorState>,
    setEtalonUpdate: (
        _id: number,
        _status: EtalonUpdateStatus,
        _verify?: EtalonEditorState['verify'],
    ) => {},
})

export function AggregateEditorActivityProvider({children}: {children: ReactNode}) {
    const [protectedDraft, setProtected] = useState(false)
    const [propertiesLocked, setPropertiesLocked] = useState(false)
    const [etalonUpdates, setEtalonUpdates] = useState<Record<number, EtalonEditorState>>({})
    const setEtalonUpdate = useCallback(
        (id: number, status: EtalonUpdateStatus, verify?: EtalonEditorState['verify']) => {
            setEtalonUpdates((previous) => ({
                ...previous,
                [id]: {
                    status,
                    revision: (previous[id]?.revision ?? 0) + Number(status === 'writing'),
                    verify,
                },
            }))
        },
        [],
    )
    const value = useMemo(
        () => ({
            protected: protectedDraft,
            setProtected,
            propertiesLocked,
            setPropertiesLocked,
            etalonUpdates,
            setEtalonUpdate,
        }),
        [protectedDraft, propertiesLocked, etalonUpdates, setEtalonUpdate],
    )
    return (
        <Activity.Provider value={value}>
            <ConfigurationDraftProvider>{children}</ConfigurationDraftProvider>
        </Activity.Provider>
    )
}

/** Сообщает соседней панели о черновике и незавершённой записи. */
export function useAggregateEditorActivity() {
    return useContext(Activity)
}
