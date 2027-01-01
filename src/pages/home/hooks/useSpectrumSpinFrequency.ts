import {skipToken, useQuery} from '@tanstack/react-query'
import {useEffect} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import type {SpectraEntry} from '@/features/measurement-selection'
import {getNatsErrorMessage, queryKeys} from '@/shared/api'

import {
    getSpectrumSpinFrequencyCapabilities,
    resolveSpectrumSpinFrequency,
    selectSpectrumSpinFrequency,
} from '../api/spectrum-spin-frequency-repository'

type SpinFrequencyResult = Awaited<ReturnType<typeof resolveSpectrumSpinFrequency>>
type SpinFrequencyView = (
    | SpinFrequencyResult
    | {
          status: 'idle' | 'loading' | 'unsupported' | 'error' | 'unavailable'
          spinFrequencyHz: null
          reason: string | null
      }
) & {retry: () => Promise<void>}

// Ключи TanStack Query сериализуются в JSON, а идентификатор сессии — Symbol.
let sessionKey = 0
useSessionStore.subscribe((next, prev) => {
    if (next.sessionId !== prev.sessionId) sessionKey++
})

/** Загружает расчётную F₀ только при открытой панели и подтверждённой возможности API. */
export function useSpectrumSpinFrequency(
    entry: SpectraEntry | undefined,
    enabled: boolean,
): SpinFrequencyView {
    const sessionId = useSessionStore((state) => state.sessionId)
    const session = sessionId ? sessionKey : null
    const selection = entry && selectSpectrumSpinFrequency(entry)
    const selector = selection?.selector
    const requested = enabled && session !== null && Boolean(selector)
    const isCurrentSession = () => useSessionStore.getState().sessionId === sessionId
    const capabilities = useQuery({
        queryKey: queryKeys.home.acousticSpinFrequencyCapabilities(session),
        queryFn: ({signal}) =>
            getSpectrumSpinFrequencyCapabilities(() => !signal.aborted && isCurrentSession()),
        enabled: requested,
        staleTime: Infinity,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    })
    const frequency = useQuery({
        queryKey: queryKeys.home.acousticSpinFrequency(
            session,
            selector?.source,
            selector?.source === 'archive' ? selector.uid : selector?.unitId,
            selector?.recordId,
            selector?.pointNo,
        ),
        queryFn: selection
            ? ({signal}) =>
                  resolveSpectrumSpinFrequency(
                      selection,
                      () => !signal.aborted && isCurrentSession(),
                  )
            : skipToken,
        enabled: requested && capabilities.data === true && !capabilities.isError,
        staleTime: 0,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    })

    const requestError = capabilities.isFetching
        ? null
        : (capabilities.error ?? (frequency.isFetching ? null : frequency.error))
    useEffect(() => {
        if (requested && requestError && useSessionStore.getState().sessionId === sessionId)
            toast.error(getNatsErrorMessage(requestError))
    }, [requested, requestError, sessionId])

    async function retry() {
        if (!requested || !isCurrentSession()) return
        if (capabilities.isError) await capabilities.refetch()
        else if (capabilities.data === true) await frequency.refetch()
    }

    const noFrequency = {spinFrequencyHz: null, reason: null, retry} as const
    if (!enabled || !entry || session === null) return {...noFrequency, status: 'idle'}
    if (!selection) return {...noFrequency, status: 'unavailable', reason: 'POINT_UNCONFIRMED'}
    if (capabilities.isFetching) return {...noFrequency, status: 'loading'}
    if (requestError)
        return {...noFrequency, status: 'error', reason: getNatsErrorMessage(requestError)}
    if (capabilities.isPending) return {...noFrequency, status: 'loading'}
    if (!capabilities.data) return {...noFrequency, status: 'unsupported'}
    if (!frequency.data) return {...noFrequency, status: 'loading'}
    return {...frequency.data, retry}
}
