import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys, RequestContextChangedError} from '@/shared/api'

import {
    etalonRouteRepository,
    EtalonRouteStaleError,
    EtalonRouteUncertainError,
    type EtalonReplacementPlan,
} from '../api/etalon-route-repository'
import type {MeasureRoute} from '../model/types'
import {
    acceptCopyVerificationMismatch,
    RouteCopyVerificationMismatch,
} from '../utils/route-copy-verification'
import {directionLabel, functionTreeLabel, unwrap} from '../utils/utils'
import {useRouteProtection} from './useRouteProtection'
import type {RoutesPageModel} from './useRoutes'

type EtalonSelection = {
    sessionId: symbol
    scope: string
    etalonId: string
    plan?: EtalonReplacementPlan
    confirmOutOfRange?: boolean
}
type EtalonAttempt = {
    sessionId: symbol
    plan: EtalonReplacementPlan
    token: symbol
    phase: 'apply' | 'verify'
}

/** Связывает выбор эталона и подтверждение с версией маршрута и текущей сессией. */
export function useEtalonRoute(
    route: MeasureRoute,
    page: RoutesPageModel,
    enabled: boolean,
    scope: string,
) {
    const client = useQueryClient()
    const {sessionId} = page
    const key = queryKeys.routesEditor.etalonReplacementRecovery(route.uid, route.id)
    const {data} = useQuery<EtalonAttempt | null>({
        queryKey: key,
        queryFn: skipToken,
        gcTime: Infinity,
    })
    const pending = data?.sessionId === sessionId ? data : null
    const [selection, setSelection] = useState<EtalonSelection | null>(null)
    const selected =
        selection?.sessionId === sessionId && selection.scope === scope ? selection : null
    const [working, setWorking] = useState(false)
    const locked = useRef(false)
    const context = useRef({mounted: false, enabled, scope})
    useLayoutEffect(() => {
        const lifecycle = context.current
        lifecycle.mounted = true
        return () => {
            lifecycle.mounted = false
        }
    }, [])
    useLayoutEffect(() => {
        context.current.enabled = enabled
        context.current.scope = scope
    }, [enabled, scope])

    const sameSession = () => !!sessionId && useSessionStore.getState().sessionId === sessionId
    const current = () =>
        context.current.mounted && context.current.scope === scope && sameSession()
    const canWrite = () => current() && context.current.enabled
    const open = !!selected || !!pending
    const busy = working || pending?.phase === 'apply'
    const sources = useQuery({
        queryKey: queryKeys.etalons,
        queryFn: etalonRouteRepository.list,
        enabled: !!selected && !selected.plan && !pending,
        retry: false,
        refetchOnMount: 'always',
    })
    useRouteProtection(page.routeNavigation, false, busy, false, false, open)

    async function work(operation: () => Promise<void>) {
        if (locked.current || !current()) return
        locked.current = true
        setWorking(true)
        try {
            await operation()
        } catch (error) {
            if (!current() || error instanceof RequestContextChangedError) return
            if (error instanceof EtalonRouteStaleError) {
                if (selected) setSelection({...selected, plan: undefined, confirmOutOfRange: false})
                await Promise.all([page.routes.refetch(), sources.refetch()])
            }
            if (current())
                toast.error(
                    error instanceof Error ? error.message : 'Не удалось загрузить маршрут.',
                )
        } finally {
            locked.current = false
            setWorking(false)
        }
    }

    async function preview() {
        const source = sources.data?.find(({etalonId}) => String(etalonId) === selected?.etalonId)
        if (!selected || !source || sources.isFetching || !canWrite()) return
        await work(async () => {
            const plan = await etalonRouteRepository.preview(route, source, canWrite)
            if (canWrite()) setSelection({...selected, plan, confirmOutOfRange: false})
        })
    }

    async function finish(verifyOnly: boolean) {
        const existing = client.getQueryData<EtalonAttempt | null>(key)
        const currentAttempt = existing?.sessionId === sessionId ? existing : null
        const plan = verifyOnly ? currentAttempt?.plan : selected?.plan
        if (
            !sessionId ||
            !plan ||
            (verifyOnly
                ? currentAttempt?.phase !== 'verify'
                : !!currentAttempt ||
                  !canWrite() ||
                  (plan.preview.outOfRangeFulcrums.length > 0 && !selected?.confirmOutOfRange))
        )
            return

        await work(async () => {
            const attempt: EtalonAttempt = {sessionId, plan, token: Symbol(), phase: 'apply'}
            client.setQueryData(key, attempt)
            function settle(phase: 'verify' | null) {
                if (
                    !sameSession() ||
                    client.getQueryData<EtalonAttempt | null>(key)?.token !== attempt.token
                )
                    return false
                client.setQueryData(key, phase === null ? null : {...attempt, phase})
                return true
            }

            try {
                const saved = verifyOnly
                    ? await etalonRouteRepository.verify(plan, sameSession, true)
                    : await etalonRouteRepository.apply(
                          plan,
                          !!selected?.confirmOutOfRange,
                          canWrite,
                          sameSession,
                      )
                if (!sameSession()) return
                const routesKey = queryKeys.routesEditor.list(route.uid, false)
                await client.cancelQueries({queryKey: routesKey, exact: true})
                if (!settle(null)) return
                if (current()) {
                    setSelection(null)
                    page.acceptSaved(saved, null)
                    toast.success('Маршрут загружен из эталона.')
                } else {
                    void client.invalidateQueries({queryKey: routesKey})
                }
                void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
                void client.invalidateQueries({
                    queryKey: queryKeys.routesEditor.list(route.uid, true),
                })
            } catch (error) {
                if (error instanceof RouteCopyVerificationMismatch) {
                    await acceptCopyVerificationMismatch(client, plan.base, error, sameSession)
                    if (settle(null) && current()) setSelection(null)
                    throw error
                }
                settle(verifyOnly || error instanceof EtalonRouteUncertainError ? 'verify' : null)
                throw error
            }
        })
    }

    return {
        open,
        busy,
        sources,
        plan: selected?.plan,
        destination: page.selectedName ?? `Агрегат №${route.uid}`,
        sourceName: sources.data?.find(({etalonId}) => String(etalonId) === selected?.etalonId)
            ?.name,
        previewFunctions: selected?.plan?.preview.expectedItems.map((item, index) => {
            const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
            const address = typeof body.fulcrumNo === 'number' ? `Опора ${body.fulcrumNo} · ` : ''
            const direction =
                typeof body.direction === 'string' ? `${directionLabel(body.direction)} · ` : ''
            return {
                key: index,
                label: address + direction + functionTreeLabel(item),
                enabled: item.enabled,
            }
        }),
        recovery: pending?.phase === 'verify',
        sourceId: selected?.etalonId ?? '',
        confirmOutOfRange: !!selected?.confirmOutOfRange,
        setOpen: (value: boolean) => {
            if (value && sessionId && canWrite() && !busy)
                setSelection({sessionId, scope, etalonId: ''})
            else if (!value && !busy && !pending) setSelection(null)
        },
        selectSource: (etalonId: string) => {
            if (selected && !busy) setSelection({...selected, etalonId, plan: undefined})
        },
        setConfirmOutOfRange: (confirmOutOfRange: boolean) => {
            if (selected?.plan && !busy) setSelection({...selected, confirmOutOfRange})
        },
        back: () => {
            if (selected && !busy) setSelection({...selected, plan: undefined})
        },
        preview,
        apply: () => finish(false),
        verify: () => finish(true),
    }
}
