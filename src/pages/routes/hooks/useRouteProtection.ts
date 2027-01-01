import {useCallback, useId, useLayoutEffect, useRef} from 'react'
import {useBeforeUnload, useBlocker, useLocation, useNavigate, type Blocker} from 'react-router'

type Protection = {dirty: boolean; busy: boolean; formDirty?: boolean; mutating?: boolean}
type BlockedTransition = Extract<Blocker, {state: 'blocked'}>

/** Управляет единственным блокировщиком для редактора и формы создания маршрута. */
export function useRouteNavigation() {
    const protections = useRef(new Map<string, Protection>())
    const approvedDestination = useRef<string | null>(null)
    const transitionVersion = useRef(0)
    const editorLocation = useLocation()
    const navigate = useNavigate()
    const hasBlockingChanges = () =>
        Array.from(protections.current.values()).some(({dirty, busy, formDirty}) =>
            Boolean(dirty || busy || formDirty),
        )
    const blocker = useBlocker(({currentLocation, nextLocation}) => {
        transitionVersion.current += 1
        if (
            approvedDestination.current ===
            nextLocation.pathname + nextLocation.search + nextLocation.hash
        ) {
            approvedDestination.current = null
            return false
        }
        if (!hasBlockingChanges()) return false
        const functionProtected = Array.from(protections.current.values()).some(
            ({formDirty, mutating}) => formDirty || mutating,
        )
        const context = (location: typeof currentLocation) => {
            const params = new URLSearchParams(location.search)
            return [
                location.pathname,
                ...[
                    'node',
                    'tree',
                    'referenceNode',
                    'route',
                    'purpose',
                    'action',
                    'createType',
                ].map((key) => params.get(key)),
                functionProtected ? params.get('function') : '',
            ].join('|')
        }
        const current = context(currentLocation)
        return current === context(editorLocation) && current !== context(nextLocation)
    })
    const latestBlocker = useRef(blocker)
    useLayoutEffect(() => {
        latestBlocker.current = blocker
    }, [blocker])

    useBeforeUnload((event) => {
        if (hasBlockingChanges()) {
            event.preventDefault()
            event.returnValue = ''
        }
    })

    function prepareTransition(confirmed: BlockedTransition) {
        const version = transitionVersion.current
        return async () => {
            if (latestBlocker.current === confirmed && transitionVersion.current === version) {
                confirmed.proceed()
                return
            }
            // Другая попытка перехода могла изменить блокировку до следующего рендера.
            const {pathname, search, hash, state} = confirmed.location
            approvedDestination.current = pathname + search + hash
            try {
                await navigate({pathname, search, hash}, {state})
            } finally {
                approvedDestination.current = null
            }
        }
    }

    const setProtection = useCallback((owner: string, value: Protection | null) => {
        if (value) protections.current.set(owner, value)
        else protections.current.delete(owner)
    }, [])
    return {blocker, setProtection, prepareTransition}
}

export type RouteNavigation = ReturnType<typeof useRouteNavigation>

/** Передаёт состояние открытого редактора в блокировщик страницы до следующей навигации. */
export function useRouteProtection(
    {setProtection}: RouteNavigation,
    dirty: boolean,
    busy: boolean,
    formDirty = false,
    mutating = false,
    enabled = true,
) {
    const owner = useId()
    useLayoutEffect(() => {
        if (!enabled) return
        setProtection(owner, {dirty, busy, formDirty, mutating})
        return () => setProtection(owner, null)
    }, [setProtection, owner, dirty, busy, formDirty, mutating, enabled])
}
