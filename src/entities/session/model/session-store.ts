import {toast} from 'sonner'
import {create} from 'zustand'

import {apiIfaces, apiMethods, ApiResponseError, diezApi, queryClient} from '@/shared/api'

import {parseLoginResponse} from './login-response'
import {writeSavedSession, type SavedSession} from './saved-session'
import type {SessionUser, UserSession} from './types'

type SessionState = {
    user: SessionUser | null
    sessionId: symbol | null
    expiredUserId: number | null
    signedOut: boolean
    setSession: (session: UserSession) => void
    clearSession: () => void
    expireSession: () => void
    restoreSession: (saved: SavedSession) => Promise<UserSession | null>
}

async function restoreSession(saved: SavedSession): Promise<UserSession | null> {
    try {
        const session = await diezApi.request(
            {iface: apiIfaces.user, method: apiMethods.loginWithToken, data: {token: saved.token}},
            (data) => (data === null ? null : parseLoginResponse(data)),
        )
        if (session?.user.id === saved.userId) return session
    } catch (error) {
        if (!(error instanceof ApiResponseError) || error.message !== 'Invalid or expired token')
            throw error
    }
    writeSavedSession(undefined, saved)
    return null
}

/** Даёт открытому редактору возможность обработать выход с несохранёнными данными. */
export function requestLogout() {
    if (window.dispatchEvent(new Event('diez-before-logout', {cancelable: true})))
        useSessionStore.getState().clearSession()
}

export const useSessionStore = create<SessionState>((set) => {
    let activeRecovery: (() => Promise<boolean>) | undefined
    let activeSaved: SavedSession | undefined

    function resetSession(expiredUserId: number | null = null) {
        activeRecovery = undefined
        activeSaved = undefined
        diezApi.setToken(undefined)
        queryClient.clear()
        set({user: null, sessionId: null, expiredUserId, signedOut: true})
    }

    function expireSession() {
        window.dispatchEvent(new Event('diez-session-expired'))
        if (activeSaved) writeSavedSession(undefined, activeSaved)
        resetSession(activeSaved?.userId)
        toast.warning('Сессия истекла. Войдите снова.', {id: 'session-expired'})
    }

    return {
        user: null,
        sessionId: null,
        expiredUserId: null,
        signedOut: false,
        restoreSession,
        expireSession,
        setSession(session) {
            const sessionId = Symbol()
            let saved: SavedSession
            let pending: Promise<boolean> | undefined

            function accept({user, token}: UserSession, previous?: SavedSession) {
                saved = {userId: user.id, token}
                activeSaved = saved
                writeSavedSession(saved, previous)
                diezApi.setToken(token, recover)
                set({user, sessionId, expiredUserId: null, signedOut: false})
            }

            async function recoverSession() {
                const restored = await restoreSession(saved)
                if (activeRecovery !== recover) return false
                if (!restored) {
                    expireSession()
                    return false
                }
                accept(restored, saved)
                return true
            }

            function recover(): Promise<boolean> {
                pending ??= recoverSession().finally(() => {
                    pending = undefined
                })
                return pending
            }

            activeRecovery = recover
            accept(session)
        },
        clearSession() {
            writeSavedSession(undefined)
            resetSession()
        },
    }
})
