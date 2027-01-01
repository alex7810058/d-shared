import {useIsMutating, useMutation, useQueryClient} from '@tanstack/react-query'
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {discoverStd510} from '../api/std510-hub-discovery'
import {std510RouteAcquisition} from '../api/std510-route-acquisition'
import {waitForStdUsbDiscovery} from './useStdUsbDiscovery'

const acquire = {mutationKey: queryKeys.dataImport.acquire, exact: true}
const exchange = {mutationKey: queryKeys.dataImport.exchange, exact: true}
type Snapshot = NonNullable<Awaited<ReturnType<typeof std510RouteAcquisition.preview>>>

/** Разделяет чтение маршрута и сохранение проверенного серверного снимка. */
export function useStd510Reception(enabled: boolean, uid?: number, measureRouteId?: number) {
    const client = useQueryClient()
    const busy = useIsMutating(acquire) + useIsMutating(exchange) > 0
    const scope = useMemo(() => ({enabled, uid, measureRouteId}), [enabled, uid, measureRouteId])
    const current = useRef<typeof scope | null>(null)
    useLayoutEffect(() => {
        current.current = scope
        return () => {
            current.current = null
        }
    }, [scope])
    const [opened, setOpened] = useState<{scope: typeof scope; snapshot: Snapshot} | null>(null)
    const snapshot = opened?.scope === scope ? opened.snapshot : null
    const mutation = useMutation({
        mutationKey: acquire.mutationKey,
        mutationFn: (operation: () => Promise<void>) => operation(),
        retry: false,
        gcTime: 0,
    })
    const isCurrent = () => current.current === scope
    const idle = () => !client.isMutating(acquire) && !client.isMutating(exchange)

    function receive() {
        if (!enabled || !uid || !measureRouteId || !idle()) return
        setOpened(null)
        mutation.mutate(async () => {
            const id = toast.loading('Идёт приём данных СТД-510…')
            try {
                await waitForStdUsbDiscovery(client, 'СТД-510')
                if (!isCurrent()) return void toast.dismiss(id)
                const status = await discoverStd510()
                if (!isCurrent()) return void toast.dismiss(id)
                if (!status.ready || !status.hubUid) {
                    toast.warning(
                        status.connectionStatus === 'DISCONNECTED'
                            ? 'Анализатор не подключён'
                            : 'Не удалось установить связь с анализатором',
                        {id},
                    )
                    return
                }
                const result = await std510RouteAcquisition.preview(
                    {uid, measureRouteId, hubUid: status.hubUid},
                    isCurrent,
                )
                if (!isCurrent()) return void toast.dismiss(id)
                if (!result) {
                    toast.warning('Не удалось получить измерения по выбранному маршруту', {id})
                    return
                }
                setOpened({scope, snapshot: result})
                if (result.canSave) toast.success('Измерения получены', {id})
                else toast.warning('Измерения не готовы к сохранению', {id})
            } catch {
                if (isCurrent()) toast.error('Ошибка считывания СТД-510', {id})
                else toast.dismiss(id)
            }
        })
    }

    function save() {
        if (!snapshot?.canSave || !isCurrent() || !idle()) return
        setOpened({scope, snapshot: {...snapshot, canSave: false}})
        mutation.mutate(async () => {
            const id = toast.loading('Сохранение измерений СТД-510…')
            const warn = () =>
                toast.warning('Сохранение измерений не подтверждено', {
                    id,
                    description: 'Проверьте измерения в базе перед повторным приёмом.',
                })
            try {
                await waitForStdUsbDiscovery(client, 'СТД-510')
                if (!isCurrent()) return void toast.dismiss(id)
                const outcome = await std510RouteAcquisition.save(snapshot, isCurrent)
                if (outcome === 'unconfirmed') warn()
                else {
                    if (isCurrent()) setOpened(null)
                    toast.success(
                        outcome === 'existing'
                            ? 'Измерения уже сохранены в базе'
                            : 'Измерения сохранены в базу',
                        {id},
                    )
                }
            } catch {
                warn()
            }
        })
    }

    return {snapshot, busy, receive, save, close: () => setOpened(null)}
}
