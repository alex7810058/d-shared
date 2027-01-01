import {type QueryClient, useIsMutating, useQuery, useQueryClient} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

import {discoverStd500} from '../api/std500-route-acquisition'
import {discoverStd510} from '../api/std510-hub-discovery'

const exchange = {mutationKey: queryKeys.dataImport.exchange, exact: true}
const reception = {mutationKey: queryKeys.dataImport.acquire, exact: true}
const discoveryKeys = {
    'СТД-500': queryKeys.dataImport.std500Connection,
    'СТД-510': queryKeys.dataImport.std510Connection,
}

/** Внутри операции обмена дожидается уже запущенной фоновой проверки USB. */
export async function waitForStdUsbDiscovery(
    client: QueryClient,
    device: keyof typeof discoveryKeys,
) {
    const queryKey = discoveryKeys[device]
    const query = client.getQueryCache().find({queryKey, exact: true})
    if (query?.state.fetchStatus === 'fetching') await query.promise?.catch(() => undefined)
}

/** Проверяет USB-подключение выбранного прибора, пока он свободен. */
export function useStdUsbDiscovery(device: keyof typeof discoveryKeys, selected: boolean) {
    const queryKey = discoveryKeys[device]
    const client = useQueryClient()
    const busy = useIsMutating(exchange) + useIsMutating(reception) > 0
    const enabled = selected && !busy
    const query = useQuery({
        queryKey,
        queryFn: async () => {
            // Таймер может сработать до получения React уведомления о начале обмена.
            if (client.isMutating(exchange) || client.isMutating(reception)) {
                await client.cancelQueries({queryKey, exact: true})
                return null
            }
            if (device === 'СТД-500') return discoverStd500()
            const status = await discoverStd510()
            if (status.ready) return true
            if (status.connectionStatus === 'DISCONNECTED') return false
            throw new Error('Не удалось установить связь с СТД-510')
        },
        enabled,
        retry: false,
        staleTime: 0,
        refetchInterval: enabled ? 15_000 : false,
    })
    if (!selected) return null
    if (query.isError) return `Не удалось обнаружить ${device}`
    if (query.data) return `${device} подключён`
    if (query.data === false) return `${device} не подключён`
    return enabled || query.isFetching ? `Проверяем подключение ${device}…` : null
}
