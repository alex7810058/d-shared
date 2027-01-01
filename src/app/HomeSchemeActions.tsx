import {useEffect, type PropsWithChildren} from 'react'
import {useBlocker} from 'react-router'

import {
    useAggregateEditorActivity,
    useSchemeObjectActions,
    useSchemeAnnotations,
} from '@/pages/database'
import {SchemeActionsContext, type SchemeLeave} from '@/widgets/home-diagnoses'

export function HomeSchemeActions({
    uid,
    beforeLeave,
    children,
}: PropsWithChildren<{uid: number; beforeLeave: SchemeLeave}>) {
    const {protected: editing} = useAggregateEditorActivity()
    const blocker = useBlocker(
        ({currentLocation, nextLocation}) =>
            (editing || !!beforeLeave.current) &&
            (currentLocation.pathname !== nextLocation.pathname ||
                new URLSearchParams(currentLocation.search).get('node') !==
                    new URLSearchParams(nextLocation.search).get('node')),
    )
    useEffect(() => {
        if (blocker.state !== 'blocked') return
        if (editing) blocker.reset()
        else if (beforeLeave.current)
            beforeLeave.current({proceed: blocker.proceed, cancel: blocker.reset})
        else blocker.proceed()
    }, [blocker, beforeLeave, editing])
    const {showProperties, renderProperties} = useSchemeObjectActions(uid)
    const annotations = useSchemeAnnotations(uid)
    return (
        <SchemeActionsContext.Provider
            value={{showProperties, renderProperties, beforeLeave, ...annotations}}
        >
            {children}
        </SchemeActionsContext.Provider>
    )
}
