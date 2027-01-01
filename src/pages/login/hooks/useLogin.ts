import {useMutation} from '@tanstack/react-query'
import {useEffect, useRef, useState} from 'react'
import {useForm} from 'react-hook-form'

import {
    parseLoginResponse,
    readSavedSession,
    useSessionStore,
    type UserSession,
} from '@/entities/session'
import {apiMethods} from '@/shared/api'
import {apiIfaces, diezApi, getNatsErrorMessage} from '@/shared/api'
import {config} from '@/shared/config'

import type {LoginRequest} from '../model/types'
import {resolveLoginForm} from '../utils/utils'

/** Управляет формой входа и пользовательской сессией, не помещая пароль в mutation variables. */
export function useLogin() {
    const form = useForm<LoginRequest>({
        defaultValues: {login: '', password: ''},
        resolver: resolveLoginForm,
    })
    const authenticated = useSessionStore((state) => state.user !== null)
    const [restoring, setRestoring] = useState(
        () =>
            !useSessionStore.getState().signedOut && Boolean(readSavedSession() || config.devLogin),
    )
    const [automaticError, setAutomaticError] = useState<unknown>()
    const autoRequest = useRef<Promise<UserSession | null> | null>(null)
    useEffect(() => {
        let cancelled = false
        async function autoLogin() {
            try {
                const {signedOut, user, restoreSession} = useSessionStore.getState()
                if (signedOut || user) return
                const saved = readSavedSession()
                const credentials = config.devLogin
                autoRequest.current ??= saved
                    ? restoreSession(saved)
                    : credentials
                      ? diezApi.request(
                            {iface: apiIfaces.user, method: apiMethods.login, data: credentials},
                            parseLoginResponse,
                        )
                      : Promise.resolve(null)
                const session = await autoRequest.current
                const current = useSessionStore.getState()
                if (cancelled || current.signedOut || current.user) return
                if (session) current.setSession(session)
                else if (saved) current.expireSession()
            } catch (error) {
                if (!cancelled) setAutomaticError(error)
            } finally {
                if (!cancelled) setRestoring(false)
            }
        }
        void autoLogin()
        return () => {
            cancelled = true
        }
    }, [])
    const mutation = useMutation({
        mutationFn: async () => {
            setAutomaticError(undefined)
            const {login, password} = form.getValues()
            const session = await diezApi.request(
                {
                    iface: apiIfaces.user,
                    method: apiMethods.login,
                    data: {login: login.trim(), password} satisfies LoginRequest,
                },
                parseLoginResponse,
            )
            useSessionStore.getState().setSession(session)
        },
        retry: false,
        gcTime: 0,
        onSuccess: () => {
            form.reset()
        },
    })
    const submit = form.handleSubmit(async () => {
        if (mutation.isPending || restoring) return
        try {
            await mutation.mutateAsync()
        } catch {
            form.resetField('password')
            form.setFocus('password')
        }
    })

    return {
        fields: {
            login: form.register('login'),
            password: form.register('password'),
        },
        errors: form.formState.errors,
        submit,
        pending: mutation.isPending || restoring,
        authenticated,
        error:
            mutation.error || automaticError
                ? getNatsErrorMessage(mutation.error ?? automaticError)
                : undefined,
    }
}
