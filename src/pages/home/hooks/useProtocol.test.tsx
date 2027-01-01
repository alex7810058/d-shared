import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi, natsClient, queryKeys} from '@/shared/api'

import {useProtocol} from './useProtocol'

afterEach(() => vi.restoreAllMocks())

test('После закрытия вкладки во время сохранения комментария запрос PDF не начинается', async () => {
    const client = new QueryClient()
    const run = {uid: 1407, diagnosticRouteId: 7124, id: 41, date: '2026-12-10T12:58:07Z'}
    const connect = vi.spyOn(natsClient, 'getConnection').mockRejectedValue(new Error('Нет связи'))
    let finish!: () => void
    const saving = new Promise<void>((resolve) => {
        finish = resolve
    })
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getDiagnosisHistory) return parse([run])
        if (command.method !== apiMethods.updateDiagnosisArchive)
            throw new Error('Неожиданный запрос')
        await saving
        return parse(command.data)
    })
    const {result, unmount} = renderHook(() => useProtocol(run.uid), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    await waitFor(() => expect(result.current.runs).toHaveLength(1))
    await act(() => result.current.editor.select(run))
    act(() => result.current.editor.form.setValue('comment', 'Новый текст', {shouldDirty: true}))
    let opened!: Promise<void>
    act(() => {
        opened = result.current.open()
    })
    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                method: apiMethods.updateDiagnosisArchive,
                data: expect.objectContaining({runId: 41, comment: 'Новый текст'}),
            }),
            expect.any(Function),
        ),
    )
    unmount()
    finish()
    await opened
    expect(connect).not.toHaveBeenCalled()
})

test('Удаление 100 из 1200 записей перечитывает только три страницы оставшейся истории', async () => {
    const client = new QueryClient()
    const uid = 12
    let rows = Array.from({length: 1200}, (_, index) => ({
        id: 1200 - index,
        uid,
        date: '2026-04-08T10:22:10Z',
        active: true,
        diagnosticRouteId: 701,
    }))
    const sizes: number[] = []
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method, data}, parse) => {
        if (method === apiMethods.getDiagnosisHistory) {
            const {limit, afterRunId} = data as {limit: number; afterRunId?: number}
            const page = rows.filter(({id}) => !afterRunId || id < afterRunId).slice(0, limit)
            sizes.push(page.length)
            return parse(page)
        }
        if (method !== apiMethods.updateDiagnosisArchive) throw Error('Неожиданный запрос')
        const change = data as {runId: number}
        rows = rows.filter(({id}) => id !== change.runId)
        return parse({...change, deleted: true})
    })
    const keys = queryKeys.home
    client.setQueryData(keys.diagnosisRun(uid, 1190), rows[10])
    client.setQueryData(keys.diagnosisRun(uid, 1100), rows[100])
    client.setQueryData(keys.displayedDiagnosis(uid), 1180)
    client.setQueryData(keys.diagnosisLaunch(uid), {completedRun: rows[30]})
    const {result} = renderHook(() => useProtocol(uid), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    await waitFor(() => expect(result.current.selected?.id).toBe(1200))
    expect(sizes.splice(0)).toEqual([500, 500, 200])
    await act(() =>
        result.current.selection.select(result.current.runs[99]!, {
            shiftKey: true,
            ctrlKey: false,
            metaKey: false,
        }),
    )
    act(() => result.current.selection.confirm())
    await act(() => result.current.selection.removeGroup())
    expect(rows).toHaveLength(1100)
    expect(sizes).toEqual([500, 500, 100])
    expect(client.getQueryData(keys.diagnosisRun(uid, 1190))).toBeNull()
    expect(client.getQueryData(keys.diagnosisRun(uid, 1100))).toEqual(rows[0])
    expect(client.getQueryData(keys.displayedDiagnosis(uid))).toBeUndefined()
    expect(client.getQueryData(keys.diagnosisLaunch(uid))).toEqual({completedRun: null})
})

test.each(['закрытие вкладки', 'отмена запроса'])(
    '%s останавливает дочитывание истории после первой страницы',
    async (action) => {
        const uid = 12
        const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
        const queryKey = queryKeys.home.diagnosisHistory(uid)
        const cached = [{id: 1, uid, date: '2026-04-08T10:22:10Z', active: true}]
        client.setQueryData(queryKey, cached)
        let release!: () => void
        const waiting = new Promise<void>((resolve) => {
            release = resolve
        })
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({data}, parse) => {
            await waiting
            const {afterRunId} = data as {afterRunId?: number}
            return parse(
                afterRunId
                    ? []
                    : Array.from({length: 500}, (_, index) => ({...cached[0], id: 501 - index})),
            )
        })
        const {unmount} = renderHook(() => useProtocol(uid), {
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        })
        await waitFor(() => expect(request).toHaveBeenCalledOnce())
        if (action === 'закрытие вкладки') unmount()
        else await client.cancelQueries({queryKey})
        await act(async () => {
            release()
            await waiting
        })
        expect(request).toHaveBeenCalledOnce()
        expect(client.getQueryData(queryKey)).toEqual(cached)
    },
)
