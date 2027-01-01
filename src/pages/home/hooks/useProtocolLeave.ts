import {useImperativeHandle, useState} from 'react'
import {useBeforeUnload, useBlocker} from 'react-router'

import type {SchemeLeave} from '@/widgets/home-diagnoses'

type Transition = Parameters<NonNullable<SchemeLeave['current']>>[0]

/** Защищает правку комментария при смене вкладки, узла дерева и раздела. */
export function useProtocolLeave(
    beforeLeave: SchemeLeave | undefined,
    dirty: boolean,
    busy: boolean,
    save: () => Promise<boolean>,
) {
    const [tab, setTab] = useState<Transition | null>(null)
    useImperativeHandle(dirty || busy ? beforeLeave : null, () => (next) => setTab(next))
    const blocker = useBlocker(
        ({currentLocation, nextLocation}) =>
            (dirty || busy) &&
            (currentLocation.pathname !== nextLocation.pathname ||
                new URLSearchParams(currentLocation.search).get('node') !==
                    new URLSearchParams(nextLocation.search).get('node')),
    )
    useBeforeUnload((event) => {
        if (dirty || busy) event.preventDefault()
    })
    const transition =
        blocker.state === 'blocked' ? {proceed: blocker.proceed, cancel: blocker.reset} : tab
    function stay() {
        transition?.cancel?.()
        setTab(null)
    }
    function discard() {
        setTab(null)
        transition?.proceed()
    }
    async function saveAndLeave() {
        if (await save()) discard()
        else stay()
    }
    return {open: !!transition, stay, discard, saveAndLeave, busy, dirty}
}
