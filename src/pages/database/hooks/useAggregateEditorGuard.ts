import {useEffect} from 'react'
import {useBlocker} from 'react-router'

import {useAggregateEditorActivity} from '../model/editor-activity'

/** Блокирует переходы страницы рабочей базы. В диалоге схемы ими управляет главная. */
export function useAggregateNavigation(guarded: boolean) {
    return useBlocker(({currentLocation, nextLocation}) => {
        if (!guarded) return false
        const current = new URLSearchParams(currentLocation.search),
            next = new URLSearchParams(nextLocation.search)
        return (
            currentLocation.pathname !== nextLocation.pathname ||
            current.get('node') !== next.get('node') ||
            current.get('referenceNode') !== next.get('referenceNode') ||
            current.get('tree') !== next.get('tree')
        )
    })
}

/** Сообщает о незавершённых правках и защищает закрытие окна и выход из сессии. */
export function useAggregateEditorGuard({
    guarded,
    dirty,
    busy,
    uncertain,
    schemesPending,
    keepDraftForLogin,
}: {
    guarded: boolean
    dirty: boolean
    busy: boolean
    uncertain: boolean
    schemesPending: boolean
    keepDraftForLogin: boolean
}) {
    const {setProtected, setPropertiesLocked} = useAggregateEditorActivity()
    useEffect(() => {
        setPropertiesLocked(busy || uncertain)
        return () => setPropertiesLocked(false)
    }, [busy, uncertain, setPropertiesLocked])
    useEffect(() => {
        setProtected(guarded)
        return () => setProtected(false)
    }, [guarded, setProtected])
    useEffect(() => {
        window.desktop?.setUnloadProtection?.(guarded)
        const prevent = (event: BeforeUnloadEvent) => {
            if (window.desktop?.setUnloadProtection || !guarded) return
            event.preventDefault()
        }
        const logout = (event: Event) => {
            if (
                busy ||
                (keepDraftForLogin
                    ? schemesPending
                    : (dirty || uncertain || schemesPending) &&
                      !window.confirm('Выйти и потерять несохранённые изменения агрегата?'))
            )
                event.preventDefault()
        }
        window.addEventListener('beforeunload', prevent)
        window.addEventListener('diez-before-logout', logout)
        return () => {
            window.desktop?.setUnloadProtection?.(false)
            window.removeEventListener('beforeunload', prevent)
            window.removeEventListener('diez-before-logout', logout)
        }
    }, [guarded, dirty, busy, uncertain, schemesPending, keepDraftForLogin])
}
