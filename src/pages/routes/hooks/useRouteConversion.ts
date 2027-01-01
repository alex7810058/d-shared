import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {
    emptyRouteDeviceRepository,
    EmptyRouteDeviceUncertainError,
    type EmptyRouteDevicePlan,
    type EmptyRouteTarget,
} from '../api/empty-route-device-repository'
import {
    routeConversionRepository,
    RouteConversionStaleError,
    RouteConversionUncertainError,
    type RouteConversionPlan,
} from '../api/route-conversion-repository'
import type {MeasureRoute} from '../model/types'
import {useRouteProtection} from './useRouteProtection'
import type {RoutesPageModel} from './useRoutes'

type RouteDevicePlan = RouteConversionPlan | EmptyRouteDevicePlan
type ConversionAttempt = {
    sessionId: symbol
    token: symbol
    phase: 'applying' | 'verify'
    plan: RouteDevicePlan
}

function useConversionAttempt(route: MeasureRoute) {
    const session = useSessionStore((state) => state.sessionId)
    const key = queryKeys.routesEditor.conversionRecovery(route.uid, route.id)
    const {data} = useQuery<ConversionAttempt | null>({
        queryKey: key,
        queryFn: skipToken,
        gcTime: Infinity,
    })
    return {key, session, pending: data?.sessionId === session ? data : null}
}

/** Указывает, что запись маршрута выполняется или требует сверки. */
export function useRouteConversionPending(route: MeasureRoute): boolean {
    return !!useConversionAttempt(route).pending
}

/** Управляет подтверждением преобразования и сверкой неизвестного результата записи. */
export function useRouteConversion(
    route: MeasureRoute,
    page: RoutesPageModel,
    active: boolean,
    onCompleted: () => void,
) {
    const client = useQueryClient()
    const {key, session, pending} = useConversionAttempt(route)
    const [plan, setPlan] = useState<RouteDevicePlan | null>(null)
    const [busy, setBusy] = useState(false)
    const locked = useRef(false)
    const mounted = useRef(false)
    const available = useRef(false)
    useLayoutEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
        }
    }, [])
    useLayoutEffect(() => {
        available.current = active && !page.unavailable
    }, [active, page.unavailable])

    const sameSession = () => !!session && useSessionStore.getState().sessionId === session
    const current = () => mounted.current && sameSession()
    const canWrite = () => current() && available.current
    const applying = pending?.phase === 'applying'
    const recovery = pending?.phase === 'verify' ? pending.plan : null
    useRouteProtection(
        page.routeNavigation,
        false,
        busy || applying,
        false,
        false,
        active || busy || !!pending,
    )

    function getAttempt() {
        const attempt = client.getQueryData<ConversionAttempt | null>(key)
        return attempt?.sessionId === session ? attempt : null
    }

    async function work(action: () => Promise<void>) {
        if (locked.current || !current()) return
        locked.current = true
        setBusy(true)
        try {
            await action()
        } catch (error) {
            if (current())
                toast.error(
                    error instanceof Error ? error.message : 'Не удалось преобразовать маршрут.',
                )
        } finally {
            locked.current = false
            setBusy(false)
        }
    }

    async function preview(target: EmptyRouteTarget) {
        if (!canWrite() || getAttempt()) return
        let prepared: RouteDevicePlan | null = null
        await work(async () => {
            let next: RouteDevicePlan
            if (route.items.length) {
                next = await routeConversionRepository.preview(route, target, canWrite)
            } else {
                next = await emptyRouteDeviceRepository.prepare(route, target, canWrite)
            }
            if (canWrite() && !getAttempt()) {
                if (!('kind' in next) && next.warnings.length)
                    toast.warning('Предупреждение пересчёта', {
                        description: next.warnings.join('\n'),
                    })
                prepared = next
            }
        })
        if (prepared && canWrite() && !getAttempt()) await finish(false, prepared)
    }

    async function finish(verifyOnly = false, prepared?: RouteDevicePlan) {
        const existing = getAttempt()
        if (!session || (verifyOnly ? existing?.phase !== 'verify' : !!existing || !canWrite()))
            return
        const candidate = verifyOnly ? existing?.plan : (prepared ?? plan)
        if (!candidate) return

        await work(async () => {
            const attempt: ConversionAttempt = existing ?? {
                sessionId: session,
                token: Symbol(),
                plan: candidate,
                phase: 'applying',
            }
            if (!verifyOnly) client.setQueryData(key, attempt)

            function settle(next: ConversionAttempt | null) {
                if (sameSession() && getAttempt()?.token === attempt.token)
                    client.setQueryData(key, next)
            }

            try {
                const saved =
                    'kind' in candidate
                        ? verifyOnly
                            ? await emptyRouteDeviceRepository.reconcile(candidate, current)
                            : await emptyRouteDeviceRepository.apply(candidate, canWrite)
                        : verifyOnly
                          ? await routeConversionRepository.reconcile(candidate, current)
                          : await routeConversionRepository.apply(
                                candidate,
                                candidate.sourceState === 'ForeignDefined',
                                canWrite,
                            )
                if (!current()) {
                    settle({...attempt, phase: 'verify'})
                    return
                }
                if (getAttempt()?.token !== attempt.token) return
                onCompleted()
                page.acceptSaved(saved, null)
                settle(null)
                void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
                toast.success('Маршрут преобразован.')
            } catch (error) {
                settle(
                    verifyOnly ||
                        error instanceof RouteConversionUncertainError ||
                        error instanceof EmptyRouteDeviceUncertainError
                        ? {...attempt, phase: 'verify'}
                        : null,
                )
                if (current() && error instanceof RouteConversionStaleError)
                    await page.routes.refetch()
                throw error
            } finally {
                setPlan(null)
            }
        })
    }

    return {
        busy: busy || applying,
        applying,
        plan: pending ? null : plan,
        recovery,
        cancel: () => setPlan(null),
        preview,
        finish,
    }
}
