import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {routesRepository} from '../../../api/routes-repository'
import {useRouteProtection} from '../../../hooks/useRouteProtection'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import {emptyRouteDevices} from '../../../model/creation'
import type {Std500RouteKind} from '../../../model/editor-mutation'
import type {MeasureRoute} from '../../../model/types'
import {fingerprint} from '../../../utils/utils'
import {
    manualStandardRepository,
    standardRouteErrorMessage,
    type ManualStandardGroup,
    isStandardWriteRejected,
    type ManualStandardRecovery,
} from '../api/manual-standard-repository'

/** Формирует и проверяет стандартный состав без повторной отправки неподтверждённой записи. */
export function useManualStandardRoute(
    route: MeasureRoute,
    page: RoutesPageModel,
    replacementFamily: keyof typeof emptyRouteDevices | null,
    enabled: boolean,
    kind?: Std500RouteKind,
    groupFamily: keyof typeof emptyRouteDevices | null = replacementFamily,
) {
    const client = useQueryClient()
    const session = useSessionStore((state) => state.sessionId)
    const key = queryKeys.routesEditor.standardRecovery(route.uid, route.id)
    const {data} = useQuery<ManualStandardRecovery | null>({
        queryKey: key,
        queryFn: skipToken,
        gcTime: Infinity,
    })
    const pending = data?.session === session ? data : null
    const [busy, setBusy] = useState(false)
    const [confirm, setConfirm] = useState(false)
    const lock = useRef(false)
    const active = useRef(false)
    const scope = `${route.uid}:${route.id}:${replacementFamily}:${groupFamily}:${String(enabled)}`
    const activeScope = useRef(scope)
    useLayoutEffect(() => {
        activeScope.current = scope
    }, [scope])
    useLayoutEffect(() => {
        active.current = true
        return () => {
            active.current = false
        }
    }, [route.uid, route.id, session])
    const sameSession = () => !!session && useSessionStore.getState().sessionId === session
    const current = () =>
        active.current && activeScope.current === scope && sameSession() && enabled
    useRouteProtection(
        page.routeNavigation,
        false,
        busy || pending?.phase === 'writing',
        false,
        busy,
        enabled || !!pending,
    )

    async function finish(verifyOnly: boolean, group?: ManualStandardGroup) {
        const family = verifyOnly ? pending?.plan.family : group ? groupFamily : replacementFamily
        // Сверка уже отправленной записи не зависит от текущего выбора прибора.
        const isCurrent = verifyOnly ? () => active.current && sameSession() : current
        if (
            lock.current ||
            !session ||
            !family ||
            !isCurrent() ||
            (!verifyOnly && (!kind || pending)) ||
            (verifyOnly && !pending)
        )
            return
        lock.current = true
        setBusy(true)
        setConfirm(false)
        let attempt = pending
        try {
            if (!verifyOnly) {
                const rows = await routesRepository.getRoutes(route.uid, current)
                const source = rows.find((row) => row.id === route.id)
                if (!source || fingerprint(source.raw) !== fingerprint(route.raw))
                    throw new Error('Маршрут изменился. Обновите данные.')
                const plan = await manualStandardRepository.preview(
                    family,
                    route.uid,
                    route.id,
                    kind!,
                    current,
                    group,
                )
                if (!current()) return
                if (
                    plan.plannedMeasureRoute.routeTypeId !== source.routeTypeId ||
                    plan.plannedMeasureRoute.name !== source.name
                )
                    throw new Error('В предпросмотре изменились вид или название маршрута.')
                const checked = (await routesRepository.getRoutes(route.uid, current)).find(
                    (row) => row.id === route.id,
                )
                if (!checked || fingerprint(checked.raw) !== fingerprint(route.raw))
                    throw new Error('Маршрут изменился. Обновите данные.')
                if (!current()) return
                if (client.getQueryData<ManualStandardRecovery | null>(key)?.session === session)
                    return
                attempt = {
                    session,
                    plan,
                    previousIds: checked.items.map((item) => item.id),
                    phase: 'writing',
                }
                client.setQueryData(key, attempt)
                await manualStandardRepository.apply(plan, current)
                attempt = {...attempt, phase: 'verify'}
                if (sameSession()) client.setQueryData(key, attempt)
            }
            if (!attempt) return
            const saved = await manualStandardRepository.readSaved(
                attempt.plan,
                attempt.previousIds,
                sameSession,
            )
            if (!isCurrent()) return
            client.setQueryData(key, null)
            if (attempt.plan.standardGroup) page.acceptSaved(saved, page.functionId, true)
            else page.acceptSaved(saved, null)
            void client.invalidateQueries({queryKey: queryKeys.dataImport.routes(route.uid)})
            toast.success(
                attempt.plan.standardGroup
                    ? 'Штатная группа добавлена.'
                    : `Стандартный маршрут ${emptyRouteDevices[family].label} сформирован.`,
            )
        } catch (error) {
            const rejected = attempt?.phase === 'writing' && isStandardWriteRejected(error)
            if (attempt && sameSession())
                client.setQueryData(key, rejected ? null : {...attempt, phase: 'verify'})
            if (rejected) {
                attempt = null
            }
            if (isCurrent())
                toast.error(
                    attempt
                        ? 'Результат записи не подтверждён. Проверьте сохранённый маршрут.'
                        : rejected
                          ? 'Маршрут не изменён. Обновите данные и повторите попытку.'
                          : standardRouteErrorMessage(error),
                )
        } finally {
            lock.current = false
            if (active.current) setBusy(false)
        }
    }
    return {
        busy,
        pending,
        confirm,
        setConfirm,
        apply: () => finish(false),
        addGroup: (group: ManualStandardGroup) => finish(false, group),
        verify: () => finish(true),
    }
}
