import {Navigate, Outlet, useLocation} from 'react-router'

import {useSessionStore} from '@/entities/session'
import {paths} from '@/shared/config/routes'

export function RequireSession() {
    const authenticated = useSessionStore((state) => state.user !== null)
    const signedOut = useSessionStore((state) => state.signedOut)
    const expiredUserId = useSessionStore((state) => state.expiredUserId)
    const location = useLocation()
    return authenticated ? (
        <Outlet />
    ) : (
        <Navigate
            to={paths.login}
            replace
            state={
                signedOut && expiredUserId === null
                    ? null
                    : {requested: location.pathname + location.search, expiredUserId}
            }
        />
    )
}
