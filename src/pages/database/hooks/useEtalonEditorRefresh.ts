import {useQueryClient, type QueryClient} from '@tanstack/react-query'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {useAggregateEditorActivity} from '../model/editor-activity'

/** Загружает проверенный черновик в кэш той же сессии до открытия редактора. */
export async function refreshEtalonDraftCache(
    client: QueryClient,
    id: number,
    sessionId = useSessionStore.getState().sessionId,
) {
    if (useSessionStore.getState().sessionId !== sessionId) return false
    const rows = await aggregateDraftApi.read(id)
    if (useSessionStore.getState().sessionId !== sessionId) return false
    const queryKey = queryKeys.database.aggregate(id)
    await client.cancelQueries({queryKey, exact: true})
    if (useSessionStore.getState().sessionId !== sessionId) return false
    client.setQueryData(queryKey, rows)
    return true
}

/** Закрывает устаревшую форму на время обмена и возвращает редактор после чтения агрегата. */
export function useEtalonEditorRefresh(id: number) {
    const client = useQueryClient()
    const sessionId = useSessionStore((state) => state.sessionId)
    const {etalonUpdates, setEtalonUpdate} = useAggregateEditorActivity()
    const state = etalonUpdates[id]
    const isCurrentSession = () => useSessionStore.getState().sessionId === sessionId
    const refresh = async (verify: (() => Promise<boolean>) | null | undefined = state?.verify) => {
        if (!isCurrentSession()) return
        setEtalonUpdate(id, 'reading', verify ?? undefined)
        try {
            if (verify && !(await verify())) {
                if (isCurrentSession()) setEtalonUpdate(id, 'read-required', verify)
                return
            }
            if ((await refreshEtalonDraftCache(client, id, sessionId)) && isCurrentSession())
                setEtalonUpdate(id, 'ready')
        } catch {
            if (isCurrentSession()) setEtalonUpdate(id, 'read-required', verify ?? undefined)
        }
    }
    return {
        state,
        start: () => {
            if (isCurrentSession()) setEtalonUpdate(id, 'writing')
        },
        refresh,
        defer: (verify: () => Promise<boolean>) => {
            if (isCurrentSession())
                setEtalonUpdate(
                    id,
                    'read-required',
                    async () => isCurrentSession() && (await verify()),
                )
        },
    }
}
