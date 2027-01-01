import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useEffectEvent, useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {
    fullRouteDeleteRepository,
    FullRouteDeleteStaleError,
    FullRouteDeleteUncertainError,
    type FullRouteDeletePlan,
} from '../api/full-route-delete-repository'
import type {MeasureRoute} from '../model/types'
import {useRouteProtection} from './useRouteProtection'
import type {RoutesPageModel} from './useRoutes'

type DeleteAttempt = {
    sessionId: symbol
    token: symbol
    phase: 'applying' | 'verify'
    plan: FullRouteDeletePlan
}

/** Подтверждает полное удаление сохранённого маршрута и восстанавливает проверку после тайм-аута. */
export function useFullRouteDelete(route: MeasureRoute, page: RoutesPageModel, enabled: boolean) {
    const client = useQueryClient()
    const key = queryKeys.routesEditor.fullDeleteRecovery(route.uid, route.id)
    const session = useSessionStore((state) => state.sessionId)
    const {data} = useQuery<DeleteAttempt | null>({
        queryKey: key,
        queryFn: skipToken,
        gcTime: Infinity,
    })
    const pending = data?.sessionId === session ? data : null
    const [previewed, setPlan] = useState<{sessionId: symbol; plan: FullRouteDeletePlan} | null>(
        null,
    )
    const plan = previewed?.sessionId === session ? previewed.plan : null
    const [busy, setBusy] = useState(false)
    const [completed, setCompleted] = useState(false)
    const [historyUnconfirmed, setHistoryUnconfirmed] = useState(false)
    const applied = useRef(false)
    const locked = useRef(false)
    const scope = useRef({mounted: false, enabled: false})

    useLayoutEffect(() => {
        const lifecycle = scope.current
        lifecycle.mounted = true
        return () => {
            lifecycle.mounted = false
        }
    }, [])
    useLayoutEffect(() => {
        scope.current.enabled = enabled
    }, [enabled])

    const sameSession = () => !!session && useSessionStore.getState().sessionId === session
    const current = () => scope.current.mounted && sameSession()
    const canWrite = () => current() && scope.current.enabled
    const applying = pending?.phase === 'applying'
    const recovery = pending?.phase === 'verify' ? pending.plan : null
    const active = busy || !!plan || !!pending || completed
    useRouteProtection(page.routeNavigation, false, busy || applying, false, false, active)
    const acceptCompletion = useEffectEvent(() => {
        if (!completed || busy || applying || applied.current || !current()) return
        applied.current = true
        void page.acceptDeleted(route)
        void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
        if (historyUnconfirmed)
            toast.warning(
                'Результат удаления подтверждён не полностью. Обратитесь к администратору.',
            )
        else toast.success('Маршрут удалён.')
    })
    useEffect(() => {
        acceptCompletion()
    }, [completed, busy, applying])

    function getAttempt() {
        const existing = client.getQueryData<DeleteAttempt | null>(key)
        return existing?.sessionId === session ? existing : null
    }

    async function work(operation: () => Promise<void>) {
        if (locked.current || !current()) return
        locked.current = true
        setBusy(true)
        try {
            await operation()
        } catch (error) {
            if (!current()) return
            if (error instanceof FullRouteDeleteStaleError) await page.routes.refetch()
            if (current())
                toast.error(error instanceof Error ? error.message : 'Не удалось удалить маршрут.')
        } finally {
            locked.current = false
            setBusy(false)
        }
    }

    async function preview(lastItemId?: number) {
        if (!session || !canWrite() || plan || getAttempt() || completed) return
        await work(async () => {
            const next = await fullRouteDeleteRepository.preview(route, canWrite)
            if (!canWrite()) return
            if (
                next.routeTypeId !== route.routeTypeId ||
                next.routeName !== (route.raw.name ?? '') ||
                next.targetDeviceTypeCode !== (route.raw.targetDeviceTypeCode ?? null) ||
                next.itemCount !== route.items.length ||
                route.items.some(({id}) => !next.itemIds.includes(id)) ||
                (lastItemId !== undefined &&
                    (next.itemCount !== 1 || next.itemIds[0] !== lastItemId))
            )
                throw new FullRouteDeleteStaleError(
                    'Сохранённая версия маршрута изменилась. Проверьте актуальный маршрут перед удалением.',
                )
            setPlan({sessionId: session, plan: next})
        })
    }

    async function finish(verifyOnly: boolean) {
        const existing = getAttempt()
        if (!session || (verifyOnly ? existing?.phase !== 'verify' : !!existing || !canWrite()))
            return
        const candidate = verifyOnly ? existing?.plan : plan
        if (!candidate?.canDelete) return

        await work(async () => {
            const attempt: DeleteAttempt = existing ?? {
                sessionId: session,
                token: Symbol(),
                phase: 'applying',
                plan: candidate,
            }
            if (!verifyOnly) client.setQueryData(key, attempt)

            function settle(next: DeleteAttempt | null) {
                if (sameSession() && getAttempt()?.token === attempt.token)
                    client.setQueryData(key, next)
            }

            try {
                if (verifyOnly) await fullRouteDeleteRepository.reconcile(candidate, current)
                else await fullRouteDeleteRepository.apply(candidate, canWrite)
                if (!current()) {
                    settle({...attempt, phase: 'verify'})
                    return
                }
                if (getAttempt()?.token !== attempt.token) return
                if (verifyOnly && candidate.deletionMode === 'logical-tombstone-preserve-history')
                    console.warn(
                        '[Маршруты] D1: повторное чтение подтверждает отсутствие активного маршрута, но не сохранность диагностических связей.',
                    )
                setHistoryUnconfirmed(
                    verifyOnly && candidate.deletionMode === 'logical-tombstone-preserve-history',
                )
                setCompleted(true)
                settle(null)
            } catch (error) {
                if (
                    candidate.deletionMode === 'logical-tombstone-preserve-history' &&
                    (verifyOnly || error instanceof FullRouteDeleteUncertainError)
                )
                    console.warn(
                        '[Маршруты] Сохранность диагностических связей не подтверждена после удаления D1.',
                        error,
                    )
                settle(
                    verifyOnly || error instanceof FullRouteDeleteUncertainError
                        ? {...attempt, phase: 'verify'}
                        : null,
                )
                throw error
            } finally {
                setPlan(null)
            }
        })
    }

    return {
        active,
        busy: busy || applying,
        plan,
        recovery,
        preview,
        cancel: () => setPlan(null),
        confirm: () => finish(false),
        verify: () => finish(true),
    }
}
