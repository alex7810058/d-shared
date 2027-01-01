import {useIsMutating, useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {falconExchange, type FalconTarget} from '../api/falcon-exchange'

const exchange = {mutationKey: queryKeys.dataImport.exchange, exact: true}
const acquire = {mutationKey: queryKeys.dataImport.acquire, exact: true}
type Discovery = Awaited<ReturnType<typeof falconExchange.discover>>
type Connection = {
    requestedHubUid?: string
    discovery?: Discovery
    target?: FalconTarget
    failed?: 'discovery' | 'selection'
}

/** Связывает выбор каталога на Hub и чтение списка файловых маршрутов. */
export function useFalconCollect(enabled: boolean) {
    const client = useQueryClient()
    const [connection, setConnection] = useState<Connection>({})
    const busy = useIsMutating(exchange) + useIsMutating(acquire) > 0
    const target = enabled ? connection.target : undefined
    const routes = useQuery({
        queryKey: queryKeys.dataImport.falconRoutes(target?.hubUid, target?.collectPath),
        queryFn: () => {
            if (!target) throw new Error('Каталог Falcon не выбран')
            return falconExchange.list(target)
        },
        enabled: !!target,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    })
    const {isError, errorUpdatedAt} = routes
    useEffect(() => {
        if (isError) toast.error('Каталог Falcon недоступен', {id: 'falcon-catalog-error'})
    }, [isError, errorUpdatedAt])
    const mutation = useMutation({
        mutationKey: exchange.mutationKey,
        mutationFn: (operation: () => Promise<void>) => operation(),
        retry: false,
        gcTime: 0,
    })
    const idle = () => !client.isMutating(exchange) && !client.isMutating(acquire)

    function discover(hubUid?: string) {
        if (!enabled || !idle()) return
        const requestedHubUid = hubUid?.trim() || undefined
        setConnection({requestedHubUid})
        mutation.mutate(async () => {
            try {
                const result = await falconExchange.discover(requestedHubUid)
                if (
                    requestedHubUid &&
                    result.hubUid.toLowerCase() !== requestedHubUid.toLowerCase()
                )
                    throw new Error('Ответ относится к другому Hub')
                setConnection({
                    requestedHubUid,
                    discovery: result,
                    target: result.collectPath
                        ? {hubUid: result.hubUid, collectPath: result.collectPath}
                        : undefined,
                })
                if (result.connectionStatus === 'COLLECT_NOT_FOUND')
                    toast.warning('Каталог Falcon не найден')
            } catch {
                setConnection({requestedHubUid, failed: 'discovery'})
                toast.error('Не удалось обратиться к Runtime Hub')
            }
        })
    }

    function select(collectPath: string) {
        const result = connection.discovery
        if (!enabled || !idle() || !result?.candidatePaths.includes(collectPath)) return
        const selecting = {requestedHubUid: connection.requestedHubUid, discovery: result}
        setConnection(selecting)
        mutation.mutate(async () => {
            try {
                const selected = await falconExchange.select({hubUid: result.hubUid, collectPath})
                setConnection({
                    ...selecting,
                    target: {hubUid: selected.hubUid, collectPath: selected.collectPath},
                })
            } catch {
                setConnection({...selecting, failed: 'selection'})
                toast.error('Не удалось выбрать каталог Falcon. Проверьте подключение.')
            }
        })
    }

    function refreshRoutes(input: FalconTarget) {
        return client.fetchQuery({
            queryKey: queryKeys.dataImport.falconRoutes(input.hubUid, input.collectPath),
            queryFn: () => falconExchange.list(input),
            staleTime: 0,
            retry: false,
        })
    }

    return {connection, target, routes, busy, idle, discover, select, refreshRoutes}
}

export type FalconCollectModel = ReturnType<typeof useFalconCollect>
