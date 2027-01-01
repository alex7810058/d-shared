import {useIsMutating, useQuery} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

import {discoverStd3300} from '../api/std3300-discovery'

const connectionMessages: Record<string, string> = {
    DISCONNECTED: 'Подключите СТД-3300 по USB.',
    AMBIGUOUS: 'Подключено несколько СТД-3300. Оставьте один прибор.',
    ATTACHMENT_CHANGED: 'Подключение СТД-3300 изменилось.',
    EXCHANGE_FAILED: 'СТД-3300 подключён по USB, но связь с ним не установлена.',
}

export function useStd3300Discovery(enabled: boolean) {
    const exchange = useIsMutating({mutationKey: queryKeys.dataImport.exchange, exact: true})
    const reception = useIsMutating({mutationKey: queryKeys.dataImport.acquire, exact: true})
    const busy = exchange + reception > 0
    const query = useQuery({
        queryKey: queryKeys.dataImport.std3300Connection,
        queryFn: discoverStd3300,
        enabled,
        retry: false,
        staleTime: 0,
        refetchOnWindowFocus: !busy,
        refetchInterval: enabled && !busy ? 15_000 : false,
    })
    if (!enabled) return null

    const deviceKey = query.isSuccess && query.data.isSuccess ? query.data.deviceKey : null
    const checking = !deviceKey && query.isFetching
    const status = query.data?.connectionStatus
    return {
        deviceKey,
        checking,
        message: deviceKey
            ? null
            : checking
              ? 'Проверяем подключение СТД-3300…'
              : (connectionMessages[status ?? ''] ?? 'Не удалось проверить подключение СТД-3300.'),
        retry: () => void query.refetch(),
    }
}
