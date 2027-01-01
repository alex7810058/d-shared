import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys, RequestContextChangedError} from '@/shared/api'

import {falconExchange, type FalconCatalogRoute} from '../api/falcon-exchange'
import type {FalconCollectModel} from './useFalconCollect'

type CatalogView = {
    scope: object
    ticket: object
    phase: 'loading' | 'ready' | 'deleting'
    entries: readonly FalconCatalogRoute[]
}

/** Удаляет подтверждённые строки из того же каталога Falcon, из которого их прочитал оператор. */
export function useFalconRouteDelete(collect: FalconCollectModel) {
    const client = useQueryClient()
    const {target} = collect
    const sessionId = useSessionStore((state) => state.sessionId)
    const scope = useMemo(() => ({target, sessionId}), [target, sessionId])
    const activeScope = useRef<object | null>(null)
    const activeTicket = useRef<object | null>(null)
    useLayoutEffect(() => {
        activeScope.current = scope
        return () => {
            activeScope.current = null
            activeTicket.current = null
        }
    }, [scope])
    const [view, setView] = useState<CatalogView | null>(null)
    const current = view?.scope === scope ? view : null
    const command = useMutation({
        mutationKey: queryKeys.dataImport.exchange,
        mutationFn: (operation: () => Promise<void>) => operation(),
        retry: false,
        gcTime: 0,
    })
    const canOpen =
        !!target && !!sessionId && !current && !collect.busy && !collect.routes.isFetching

    function isActive(ticket: object) {
        return (
            activeScope.current === scope &&
            activeTicket.current === ticket &&
            useSessionStore.getState().sessionId === sessionId
        )
    }

    function clear() {
        activeTicket.current = null
        setView(null)
    }

    function open() {
        if (!canOpen || !target || !collect.idle() || activeTicket.current) return
        const ticket = {}
        activeTicket.current = ticket
        setView({scope, ticket, phase: 'loading', entries: []})
        void collect.refreshRoutes(target).then(
            ({routes}) => {
                if (isActive(ticket)) setView({scope, ticket, phase: 'ready', entries: routes})
            },
            () => {
                if (isActive(ticket)) clear()
            },
        )
    }

    function execute(locations: readonly string[]) {
        if (!target || current?.phase !== 'ready' || !isActive(current.ticket) || !collect.idle())
            return
        const selected = new Set(locations)
        const entries = current.entries.filter(({routeLocation}) => selected.has(routeLocation))
        if (!entries.length || entries.length !== selected.size) return
        setView({...current, phase: 'deleting'})
        command.mutate(async () => {
            const id = toast.loading('Удаление маршрутов из Falcon…')
            const isCurrent = () => isActive(current.ticket)
            const unconfirmed: string[] = []
            let attempted = 0
            let reported = false
            try {
                for (const {routeLocation, routeName} of entries) {
                    if (!isCurrent()) return
                    attempted += 1
                    try {
                        await falconExchange.deleteRoute(target, routeLocation, isCurrent)
                    } catch (error) {
                        if (error instanceof RequestContextChangedError) {
                            attempted -= 1
                            return
                        }
                        if (!isCurrent()) return
                        unconfirmed.push(`${routeName} (${routeLocation})`)
                    }
                }
                if (!isCurrent()) return
                const refreshed = await collect.refreshRoutes(target).then(
                    () => true,
                    () => false,
                )
                if (!isCurrent()) return
                const refreshNotice = refreshed ? '' : ' Прочитайте каталог Falcon повторно.'
                if (unconfirmed.length) {
                    toast.warning(
                        unconfirmed.length === entries.length
                            ? 'Удаление маршрутов не подтверждено'
                            : 'Удаление подтверждено не для всех выбранных маршрутов',
                        {
                            id,
                            description: `Нет подтверждения для: ${unconfirmed.join(', ')}.${refreshNotice}`,
                        },
                    )
                } else if (refreshed) toast.success('Маршруты удалены из Falcon', {id})
                else toast.warning('Маршруты удалены, но каталог Falcon не обновлён', {id})
                reported = true
            } finally {
                if (isCurrent()) {
                    if (!reported) toast.dismiss(id)
                    clear()
                } else if (attempted && useSessionStore.getState().sessionId === sessionId) {
                    void client.invalidateQueries({
                        queryKey: queryKeys.dataImport.falconRoutes(
                            target.hubUid,
                            target.collectPath,
                        ),
                        exact: true,
                        refetchType: 'none',
                    })
                    toast.warning('Проверьте результат удаления в каталоге Falcon', {id})
                } else toast.dismiss(id)
            }
        })
    }

    return {
        canOpen,
        opened: !!current,
        loading: current?.phase === 'loading',
        busy: current?.phase === 'deleting',
        entries: current?.entries ?? [],
        open,
        close: () => {
            if (current?.phase !== 'deleting') clear()
        },
        execute,
    }
}

export type FalconRouteDeleteModel = ReturnType<typeof useFalconRouteDelete>
