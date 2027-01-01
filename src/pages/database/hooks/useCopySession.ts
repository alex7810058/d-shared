import {useLayoutEffect, useRef} from 'react'

import {useSessionStore} from '@/entities/session'

/** Ответ и последующая запись относятся только к тому входу, при котором началась операция. */
export function useCopySession() {
    const sessionId = useSessionStore((state) => state.sessionId)
    const mounted = useRef(false)
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    return {
        sessionId,
        isCurrent: () => mounted.current && useSessionStore.getState().sessionId === sessionId,
    }
}
