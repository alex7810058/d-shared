import {
    skipToken,
    useMutation,
    useMutationState,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {cancelForecast, getForecastProgress, type ForecastKey} from '../api/forecast-progress'

export type ForecastLaunch = {key: ForecastKey; sessionId: symbol | null}

/** Наблюдает за запросом в текущей сессии, в том числе после возврата к агрегату. */
export function useForecastProgress(uid: number) {
    const client = useQueryClient()
    const sessionId = useSessionStore((state) => state.sessionId)
    const filter = {mutationKey: queryKeys.forecasts.prognoseForDate(uid), exact: true}
    const launches = useMutationState({
        filters: {...filter, status: 'pending'},
        select: (mutation) => mutation.state.variables as ForecastLaunch,
    })
    const key = launches.find((launch) => launch.sessionId === sessionId)?.key
    const current = () =>
        sessionId === useSessionStore.getState().sessionId &&
        client.isMutating({
            ...filter,
            predicate: (mutation) =>
                (mutation.state.variables as ForecastLaunch).key.progressId === key?.progressId,
        }) > 0
    const progress = useQuery({
        queryKey: queryKeys.forecasts.progress(uid, key?.progressId),
        queryFn: key
            ? ({signal}) => getForecastProgress(key, () => !signal.aborted && current())
            : skipToken,
        refetchInterval: (query) => (query.state.data?.isTerminal ? false : 300),
        gcTime: 0,
        retry: false,
    })
    const cancelKey = queryKeys.forecasts.cancel(uid, key?.progressId)
    const cancel = useMutation({
        mutationKey: cancelKey,
        mutationFn: (run: ForecastKey) => cancelForecast(run, current),
        retry: false,
        onSuccess: ({status}) => {
            if (current() && status === 'NotFound')
                toast.warning('Сервер не нашёл запущенный прогноз. Остановка не подтверждена')
        },
        onError: () => {
            if (current()) toast.error('Не удалось остановить прогноз')
        },
    })
    if (!key) return null
    const snapshot = progress.data?.found ? progress.data : null
    const status = cancel.data?.progressId === key.progressId ? cancel.data.status : null
    const saving = status === 'WriteStarted' || snapshot?.stage === 'persist.begin'
    const stopping =
        !saving && (cancel.isPending || status === 'Cancelled' || snapshot?.status === 'Cancelled')
    const locked =
        stopping ||
        saving ||
        status === 'AlreadyCompleted' ||
        snapshot?.isTerminal ||
        snapshot?.stage === 'reply.begin'
    const phasePercent =
        snapshot?.percentScope === 'phase' &&
        (snapshot.workPhase === 'DP' || snapshot.workPhase === 'DS')
    return {
        percent: phasePercent && !locked ? (snapshot.percent ?? null) : null,
        phase: snapshot?.workPhase,
        stopping,
        saving,
        stop: locked
            ? undefined
            : () => {
                  if (current() && !client.isMutating({mutationKey: cancelKey})) cancel.mutate(key)
              },
    }
}
