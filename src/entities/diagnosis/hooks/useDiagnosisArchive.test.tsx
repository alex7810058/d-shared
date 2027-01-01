import {QueryClient, QueryClientProvider, QueryObserver} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {diezApi, queryKeys} from '@/shared/api'

import {useDiagnosisArchive} from './useDiagnosisArchive'

const key = queryKeys.home.diagnosisHistory(1407)
const run = {
    id: 71,
    date: '2026-11-24T23:59:59.999998Z',
    diagnosticRouteId: 7124,
    comment: 'Прежний текст',
}
const other = {...run, id: 72}
function setup() {
    const client = new QueryClient()
    client.setQueryData(key, [run, other])
    useSessionStore.setState({sessionId: Symbol()})
    const {result} = renderHook(() => useDiagnosisArchive(1407), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    return {client, result}
}
afterEach(() => {
    vi.restoreAllMocks()
    useSessionStore.getState().clearSession()
})

test.each(['activity', 'delete', 'comment'] as const)(
    'Изменение архива (%s) сбрасывает ряды для прогноза только при изменении состава истории',
    async (action) => {
        const {client, result} = setup()
        const {trendHistory, trendDefects} = queryKeys.home
        const trends = [
            trendHistory(1407, '2026-11-01', '2026-11-30'),
            trendDefects(1407, '2026-11-24', '2026-11-25'),
        ]
        const neighbor = trendHistory(1408, '2026-11-01', '2026-11-30')
        for (const trend of trends) client.setQueryData(trend, [run, other])
        client.setQueryData(neighbor, [other])
        vi.spyOn(diezApi, 'request').mockImplementation(async (_, read) =>
            read({
                uid: 1407,
                diagnosticRouteId: 7124,
                runId: run.id,
                active: false,
                deleted: action === 'delete',
                comment: 'Новый',
            }),
        )
        await act(async () => {
            const archive = result.current
            const saved =
                action === 'delete'
                    ? await archive.remove(run)
                    : action === 'activity'
                      ? await archive.setActive(run, false)
                      : await archive.setComment(run, 'Новый')
            expect(saved).toBe(true)
        })
        for (const trend of trends) {
            expect(client.getQueryData(trend)).toEqual(
                action === 'comment' ? [run, other] : undefined,
            )
        }
        expect(client.getQueryData(neighbor)).toEqual([other])
    },
)

test('Если ответ относится к соседнему ID, текст и активность не меняются', async () => {
    const {client, result} = setup()
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, read) =>
            read({uid: 1407, diagnosticRouteId: 7124, runId: 72, comment: 'Новый'}),
        )
    await act(async () => {
        expect(await result.current.setComment(run, 'Новый')).toBe(false)
    })
    expect(request).toHaveBeenCalledTimes(1)
    expect(client.getQueryData(key)).toEqual([run, other])
})

test('Смена пользователя во время удаления не меняет архив нового сеанса', async () => {
    const {client, result} = setup()
    let finish!: () => void
    const reply = new Promise<void>((resolve) => {
        finish = resolve
    })
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, read) => {
        await reply
        return read({uid: 1407, diagnosticRouteId: 7124, runId: 71, deleted: true})
    })
    let saved!: Promise<boolean>
    act(() => {
        saved = result.current.remove(run)
    })
    await waitFor(() => expect(request).toHaveBeenCalledOnce())
    await act(async () => {
        useSessionStore.setState({sessionId: Symbol()})
        finish()
        expect(await saved).toBe(false)
    })
    expect(client.getQueryData(key)).toEqual([run, other])
})

test('Устаревший обработчик не отправляет изменение из следующего сеанса', async () => {
    const {result} = setup()
    const request = vi.spyOn(diezApi, 'request')
    const {setActive} = result.current
    act(() => useSessionStore.setState({sessionId: Symbol()}))
    expect(await setActive(run, false)).toBe(false)
    expect(request).not.toHaveBeenCalled()
})

test('Сбой обновления кэша сохраняет число подтверждённых удалений и снимает блокировку', async () => {
    const {client, result} = setup()
    const warning = vi.spyOn(toast, 'error')
    const readHistory = vi
        .fn<() => Promise<(typeof run)[]>>()
        .mockRejectedValue(Error('Сбой чтения'))
    const observer = new QueryObserver(client, {
        queryKey: key,
        queryFn: readHistory,
        staleTime: Infinity,
        retry: false,
    })
    const unsubscribe = observer.subscribe(() => {})
    vi.spyOn(diezApi, 'request').mockImplementation(async ({data}, read) =>
        read({...(data as {runId: number}), deleted: true}),
    )
    await act(async () => {
        expect(await result.current.removeMany([run, other])).toBe(2)
    })
    unsubscribe()
    expect(readHistory).toHaveBeenCalledOnce()
    expect(result.current.pending).toBe(false)
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('обновить'), expect.any(Object))
    expect(client.getQueryData(key)).toEqual([])
})
