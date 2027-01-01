import {
    MutationCache,
    onlineManager,
    QueryClient,
    QueryClientProvider,
    useQuery,
} from '@tanstack/react-query'
import {act, render, renderHook, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type {ReactNode} from 'react'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {diagnosisRepository} from '@/entities/diagnosis'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'
import {Toaster} from '@/shared/ui/sonner'

import {UnknownDiagnosisResultError} from '../api/diagnosis-errors'
import {cancelDiagnosis, getDiagnosisLaunchResult} from '../api/diagnosis-launch-control'
import * as repository from '../api/diagnosis-launch-repository'
import {diagnosisToastId} from './diagnosis-notification'
import {readSavedLaunch} from './diagnosis-session'
import {useDiagnosisLaunch} from './useDiagnosisLaunch'

vi.mock('../api/diagnosis-launch-repository')
vi.mock('../api/diagnosis-launch-control')
vi.mock('@/entities/diagnosis', () => ({
    diagnosisRepository: {
        getHistory: vi.fn<typeof diagnosisRepository.getHistory>(async () => []),
    },
}))

const progressId = '32c768f2-caf4-4d7e-b1d7-78327fbe059e'
const key = {uid: 8, diagnosticRouteId: 7001, date: '2019-08-03T13:35:01.000Z', progressId}
const storageKey = 'diez:diagnosis:42:8'

afterEach(() => {
    vi.restoreAllMocks()
    toast.dismiss()
    sessionStorage.removeItem(storageKey)
    useSessionStore.setState({user: null, sessionId: null})
})

test('после нового входа того же оператора не запускает отложенную команду старого сеанса', async () => {
    const user = {id: 42, login: 'operator', name: 'Оператор'}
    useSessionStore.setState({user, sessionId: Symbol()})
    let resume!: () => void
    const waiting = new Promise<void>((resolve) => {
        resume = resolve
    })
    const client = new QueryClient({mutationCache: new MutationCache({onMutate: () => waiting})})
    const {result} = renderHook(() => useDiagnosisLaunch(8), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    act(() => result.current.mutation.mutate({diagnosticRouteId: 7001, date: key.date}))
    act(() => useSessionStore.setState({user, sessionId: Symbol()}))
    await act(async () => resume())
    await waitFor(() => expect(result.current.pending).toBe(false))
    expect(repository.launchDiagnosis).not.toHaveBeenCalled()
})

test('при выходе во время ожидания сети убирает подготовку ещё до отправки команды', async () => {
    const user = {id: 42, login: 'operator', name: 'Оператор'}
    useSessionStore.setState({user, sessionId: Symbol()})
    const client = new QueryClient()
    const {result} = renderHook(() => useDiagnosisLaunch(8), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    const dismiss = vi.spyOn(toast, 'dismiss')
    const online = onlineManager.isOnline()
    try {
        onlineManager.setOnline(false)
        act(() => result.current.mutation.mutate({diagnosticRouteId: 7001, date: key.date}))
        await waitFor(() => expect(result.current.mutation.isPaused).toBe(true))
        act(() => useSessionStore.setState({user: null, sessionId: null}))
        expect(dismiss).toHaveBeenCalledExactlyOnceWith(diagnosisToastId(8))
    } finally {
        onlineManager.setOnline(online)
    }
    await waitFor(() => expect(result.current.pending).toBe(false))
    expect(repository.launchDiagnosis).not.toHaveBeenCalled()
})

test('обновление токена в том же сеансе сохраняет расчёт и предупреждение о наряде', async () => {
    const user = {id: 42, login: 'operator', name: 'Оператор'}
    useSessionStore.setState({user, sessionId: Symbol()})
    const warning = vi.spyOn(toast, 'warning')
    const expected = {id: 47, date: key.date, repairJobsUnavailable: true}
    vi.mocked(getDiagnosisLaunchResult).mockResolvedValueOnce(expected)
    vi.mocked(repository.launchDiagnosis).mockImplementationOnce(async (_, __, options) => {
        options?.onStart?.(key)
        useSessionStore.setState({user: {...user}})
        expect(options?.signal?.aborted).toBe(false)
    })
    const client = new QueryClient()
    const {result} = renderHook(() => useDiagnosisLaunch(8), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    await act(() => result.current.mutation.mutateAsync({diagnosticRouteId: 7001, date: key.date}))
    await waitFor(() => expect(result.current.completedRun).toEqual(expected))
    expect(warning).toHaveBeenCalledOnce()
    expect(sessionStorage.getItem(storageKey)).toBeNull()
})

test('смена сеанса во время расчёта прерывает запросы и оставляет ключ для восстановления', async () => {
    const user = {id: 42, login: 'operator', name: 'Оператор'}
    useSessionStore.setState({user, sessionId: Symbol()})
    vi.mocked(getDiagnosisLaunchResult).mockClear()
    vi.mocked(repository.launchDiagnosis).mockImplementationOnce(async (_, __, options) => {
        options?.onStart?.(key)
        useSessionStore.setState({user, sessionId: Symbol()})
    })
    const client = new QueryClient()
    const {result} = renderHook(() => useDiagnosisLaunch(8), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    await act(async () => {
        await expect(
            result.current.mutation.mutateAsync({diagnosticRouteId: 7001, date: key.date}),
        ).rejects.toMatchObject({name: 'AbortError'})
    })
    expect(getDiagnosisLaunchResult).not.toHaveBeenCalled()
    expect(readSavedLaunch(storageKey, key.uid)).toEqual(key)
})

test('выбирает подтверждённый диагноз, даже если на то же время в истории есть другая запись', async () => {
    const date = '2026-04-08T10:16:26.123456Z'
    const expected = {id: 49, date}
    vi.mocked(diagnosisRepository.getHistory).mockResolvedValueOnce([{id: 46, date}])
    vi.mocked(getDiagnosisLaunchResult).mockResolvedValueOnce(expected)
    vi.mocked(repository.launchDiagnosis).mockImplementationOnce(async (uid, request, options) => {
        options?.onStart?.({uid, ...request, progressId})
    })
    const client = new QueryClient()
    const {result} = renderHook(() => useDiagnosisLaunch(1346), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })

    await act(() => result.current.mutation.mutateAsync({diagnosticRouteId: 7008, date}))

    await waitFor(() => expect(result.current).toMatchObject({revision: 1, completedRun: expected}))
    expect(diagnosisRepository.getHistory).not.toHaveBeenCalled()
    expect(getDiagnosisLaunchResult).toHaveBeenCalledWith({
        uid: 1346,
        diagnosticRouteId: 7008,
        date,
        progressId,
    })
})

test('запуск передаёт флаг работ даже при выключении, сбой подбора не прячет диагноз', async () => {
    const warning = vi.spyOn(toast, 'warning')
    const expected = {id: 47, date: key.date, repairJobsUnavailable: true}
    vi.mocked(getDiagnosisLaunchResult).mockResolvedValueOnce(expected)
    vi.mocked(repository.launchDiagnosis).mockImplementationOnce(async (uid, request, options) => {
        expect(options?.repairJobs).toEqual({auto: false, minPrb: 0.9, minStrength: 2})
        options?.onStart?.({uid, ...request, progressId})
    })
    const client = new QueryClient()
    const {result} = renderHook(() => useDiagnosisLaunch(8), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    await act(() => result.current.mutation.mutateAsync({diagnosticRouteId: 7001, date: key.date}))
    await waitFor(() => expect(result.current.completedRun?.id).toBe(47))
    expect(warning).toHaveBeenCalledOnce()
    expect(warning).toHaveBeenCalledWith(
        'Диагноз сохранён, но обновить список работ для наряда не удалось',
        expect.objectContaining({id: expect.any(String)}),
    )
})

test('восстанавливает прогресс и завершает расчёт независимо от обновления значка', async () => {
    vi.mocked(getDiagnosisLaunchResult).mockResolvedValueOnce({id: 46, date: key.date})
    let finish!: () => void
    const run = new Promise<void>((resolve) => {
        finish = resolve
    })
    const launch = vi.mocked(repository.launchDiagnosis).mockReturnValueOnce(run)
    const client = new QueryClient()
    const treeStateKey = queryKeys.equipment.legacyTreeState(8)
    const otherTreeStateKey = queryKeys.equipment.legacyTreeState(9)
    client.setQueryData(treeStateKey, null)
    client.setQueryData(otherTreeStateKey, null)
    const wrapper = ({children}: {children: ReactNode}) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const treeState = renderHook(
        () =>
            useQuery({
                queryKey: treeStateKey,
                queryFn: () => new Promise<null>(() => {}),
                staleTime: Infinity,
            }),
        {wrapper},
    )
    const readLatest = vi
        .fn<() => Promise<number>>()
        .mockResolvedValue(46)
        .mockImplementationOnce(() => new Promise<number>(() => {}))
    const latest = renderHook(
        () => useQuery({queryKey: queryKeys.home.latestDiagnosis(8), queryFn: readLatest}),
        {wrapper},
    )
    const before = renderHook(() => useDiagnosisLaunch(8), {wrapper})
    const result = before.result.current.mutation.mutateAsync({
        diagnosticRouteId: 7001,
        date: '2019-08-03T13:35:01Z',
    })
    await waitFor(() => expect(launch).toHaveBeenCalledOnce())
    const options = launch.mock.calls[0]?.[2]
    options?.onStart?.(key)
    before.unmount()

    expect(options?.signal?.aborted).not.toBe(true)
    act(() => {
        options?.onProgress?.({
            found: true,
            status: 'Running',
            contractVersion: 'dies-diagnostic-runtime-progress.v2',
            dpCompleted: 12,
        })
    })
    const after = renderHook(() => useDiagnosisLaunch(8), {wrapper})
    expect(after.result.current.pending).toBe(true)
    expect(after.result.current.progress?.dpCompleted).toBe(12)
    await act(async () => {
        finish()
        await result
    })
    await waitFor(() => expect(after.result.current.revision).toBe(1))
    expect(launch).toHaveBeenCalledOnce()
    expect(client.getQueryState(treeStateKey)?.isInvalidated).toBe(true)
    expect(client.getQueryState(otherTreeStateKey)?.isInvalidated).toBe(false)
    expect(treeState.result.current.fetchStatus).toBe('fetching')
    await waitFor(() => expect(latest.result.current.data).toBe(46))
})

test.each([
    [
        'параметры прогноза по значению',
        (uid: number) => queryKeys.forecasts.parameters(uid, 7001, 46),
    ],
    [
        'тренды параметров',
        (uid: number) => queryKeys.home.trendHistory(uid, '2019-08-01', '2019-08-04'),
    ],
    [
        'тренды дефектов',
        (uid: number) => queryKeys.home.trendDefects(uid, '2019-08-01', '2019-08-04'),
    ],
] as const)(
    'после пересчёта того же ID перечитывает %s только для своего агрегата',
    async (_, getKey) => {
        vi.mocked(getDiagnosisLaunchResult).mockResolvedValueOnce({id: 46, date: key.date})
        vi.mocked(repository.launchDiagnosis).mockImplementationOnce(async (_, __, options) => {
            options?.onStart?.(key)
        })
        const client = new QueryClient({defaultOptions: {queries: {staleTime: 60_000}}})
        const read = (uid: number) =>
            client.fetchQuery({queryKey: getKey(uid), queryFn: async () => [2, 4]})
        client.setQueryData(getKey(8), [2, 3])
        client.setQueryData(getKey(9), [2, 3])
        const {result} = renderHook(() => useDiagnosisLaunch(8), {
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        })

        await act(() =>
            result.current.mutation.mutateAsync({diagnosticRouteId: 7001, date: key.date}),
        )

        expect(await read(8)).toEqual([2, 4])
        expect(await read(9)).toEqual([2, 3])
    },
)

test.each([true, false])(
    'проверяет сохранённый запуск без повторной диагностики (автовосстановление: %s)',
    async (restore) => {
        const user = {id: 42, login: 'operator', name: 'Оператор'}
        useSessionStore.setState({user})
        sessionStorage.setItem(storageKey, JSON.stringify(key))
        const launch = vi.mocked(repository.launchDiagnosis)
        launch.mockClear()
        const resume = vi
            .mocked(repository.resumeDiagnosis)
            .mockImplementationOnce(async (_, __, onProgress) => {
                const progress = {
                    found: true,
                    status: 'Running',
                    contractVersion: 'dies-diagnostic-runtime-progress.v2',
                }
                onProgress(progress)
                return {...progress, status: 'Succeeded'}
            })
        vi.mocked(getDiagnosisLaunchResult)
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({id: 46, date: key.date})
        const client = new QueryClient()
        const wrapper = ({children}: {children: ReactNode}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        )
        const screen = renderHook(() => useDiagnosisLaunch(8, restore), {wrapper})
        try {
            if (!restore)
                await act(() =>
                    screen.result.current.mutation.mutateAsync({
                        diagnosticRouteId: 7002,
                        date: '2019-08-04T13:35:01.000Z',
                    }),
                )
            await waitFor(() => expect(sessionStorage.getItem(storageKey)).toBeNull())
            expect(resume).toHaveBeenCalledExactlyOnceWith(
                key,
                expect.any(AbortSignal),
                expect.any(Function),
            )
            expect(launch).not.toHaveBeenCalled()
            await waitFor(() =>
                expect(screen.result.current.completedRun).toEqual({id: 46, date: key.date}),
            )
            expect(getDiagnosisLaunchResult).toHaveBeenLastCalledWith(key)
        } finally {
            screen.unmount()
        }
    },
)

test.each([true, false])(
    'после потери ответа проверяет архив по ключу и не перезапускает расчёт (найдено: %s)',
    async (found) => {
        const warning = vi.spyOn(toast, 'warning')
        const success = vi.spyOn(toast, 'success')
        useSessionStore.setState({user: {id: 42, login: 'operator', name: 'Оператор'}})
        const launch = vi
            .mocked(repository.launchDiagnosis)
            .mockImplementationOnce(async (_, __, options) => {
                options?.onStart?.(key)
                throw new UnknownDiagnosisResultError()
            })
        const expected = found ? {id: 46, date: key.date} : null
        vi.mocked(getDiagnosisLaunchResult).mockResolvedValue(expected)
        const resume = vi.mocked(repository.resumeDiagnosis).mockResolvedValue(null)
        const client = new QueryClient()
        const {result} = renderHook(() => useDiagnosisLaunch(8), {
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        })
        act(() =>
            result.current.mutation.mutate({
                diagnosticRouteId: key.diagnosticRouteId,
                date: key.date,
            }),
        )
        await waitFor(() =>
            expect(result.current.mutation.status).toBe(found ? 'success' : 'error'),
        )
        expect(result.current.completedRun).toEqual(expected)
        expect(launch).toHaveBeenCalledOnce()
        expect(resume).toHaveBeenCalledTimes(found ? 0 : 1)
        expect(getDiagnosisLaunchResult).toHaveBeenCalledWith(key)
        expect(sessionStorage.getItem(storageKey)).toBe(found ? null : JSON.stringify(key))
        expect(success).toHaveBeenCalledTimes(found ? 1 : 0)
        const description = expect.stringMatching(/Результат сохранения неизвестен/)
        expect(warning.mock.calls.map(([title, options]) => [title, options?.description])).toEqual(
            found ? [] : [['Не удалось подтвердить запись диагноза', description]],
        )
    },
)

test.each([true, false])(
    'после Failed без подтверждения записи сохраняет ключ (архив доступен: %s)',
    async (available) => {
        const warning = vi.spyOn(toast, 'warning')
        useSessionStore.setState({user: {id: 42, login: 'operator', name: 'Оператор'}})
        sessionStorage.setItem(storageKey, JSON.stringify(key))
        vi.mocked(getDiagnosisLaunchResult).mockImplementation(async () => {
            if (!available) throw new Error('Потеря соединения')
            return null
        })
        vi.mocked(repository.resumeDiagnosis).mockResolvedValue({
            found: true,
            status: 'Failed',
            contractVersion: 'dies-diagnostic-runtime-progress.v2',
        })
        const client = new QueryClient()
        const {result} = renderHook(() => useDiagnosisLaunch(8, true), {
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        })
        await waitFor(() =>
            expect(result.current.mutation.error).toBeInstanceOf(UnknownDiagnosisResultError),
        )
        expect(warning).toHaveBeenCalledWith(
            'Не удалось подтвердить запись диагноза',
            expect.objectContaining({
                description: expect.stringMatching(/Результат сохранения неизвестен/),
            }),
        )
        expect(getDiagnosisLaunchResult).toHaveBeenCalledTimes(2)
        expect(sessionStorage.getItem(storageKey)).toBe(JSON.stringify(key))
        expect(repository.launchDiagnosis).not.toHaveBeenCalled()
    },
)

test.each([
    {date: '2026-12-26'},
    {date: '2026-12-26T14:00:00'},
    {date: '2026-12-26T14:00:00.12345678Z'},
    {progressId: '00000000-0000-0000-0000-000000000000'},
])('игнорирует повреждённый ключ запуска %o', (invalid) => {
    sessionStorage.setItem(storageKey, JSON.stringify({...key, ...invalid}))
    expect(readSavedLaunch(storageKey, 8)).toBeUndefined()
})

test('отменяет восстановленный расчёт без ожидания зависшего опроса и предупреждает о записи измерений', async () => {
    const user = userEvent.setup()
    useSessionStore.setState({user: {id: 42, login: 'operator', name: 'Оператор'}})
    sessionStorage.setItem(storageKey, JSON.stringify({...key, confirmedPreprocessing: true}))
    vi.mocked(getDiagnosisLaunchResult).mockResolvedValue(null)
    vi.mocked(cancelDiagnosis).mockResolvedValueOnce('Cancelled')
    vi.mocked(repository.resumeDiagnosis).mockImplementationOnce(async (_, __, onProgress) => {
        onProgress({
            found: true,
            status: 'Running',
            contractVersion: 'dies-diagnostic-runtime-progress.v2',
        })
        return new Promise<never>(() => {})
    })
    render(<Toaster />)
    const client = new QueryClient()
    const {result} = renderHook(() => useDiagnosisLaunch(8, true), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    await user.click(await screen.findByRole('button', {name: 'Отменить'}))
    expect(await screen.findByText('Обработанные измерения сохранены.')).toBeInTheDocument()
    await waitFor(() => expect(result.current.pending).toBe(false))
    expect(sessionStorage.getItem(storageKey)).toBeNull()
    expect(repository.launchDiagnosis).not.toHaveBeenCalled()
    expect(getDiagnosisLaunchResult).toHaveBeenCalledExactlyOnceWith(key)
})

test.each(['Succeeded', 'Cancelled', 'Failed'])(
    'не подменяет новый запрос предыдущим запуском со статусом %s',
    async (status) => {
        useSessionStore.setState({user: {id: 42, login: 'operator', name: 'Оператор'}})
        sessionStorage.setItem(storageKey, JSON.stringify(key))
        const next = {
            ...key,
            diagnosticRouteId: 7002,
            progressId: '44c768f2-caf4-4d7e-b1d7-78327fbe059e',
        }
        const launch = vi
            .mocked(repository.launchDiagnosis)
            .mockImplementationOnce(async (_, __, options) => {
                options?.onStart?.(next)
            })
        vi.mocked(getDiagnosisLaunchResult).mockImplementation(async (identity) => {
            if (identity.progressId === key.progressId)
                return status === 'Succeeded' ? {id: 46, date: key.date} : null
            return {id: 49, date: next.date}
        })
        vi.mocked(repository.resumeDiagnosis).mockResolvedValueOnce({
            found: true,
            status,
            contractVersion: 'dies-diagnostic-runtime-progress.v2',
        })
        const client = new QueryClient()
        const {result} = renderHook(() => useDiagnosisLaunch(8), {
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        })
        const request = {diagnosticRouteId: next.diagnosticRouteId, date: next.date}
        await act(() => result.current.mutation.mutateAsync(request))
        await waitFor(() => expect(result.current.completedRun?.id).toBe(49))
        expect(launch).toHaveBeenCalledExactlyOnceWith(8, request, expect.any(Object))
        expect(getDiagnosisLaunchResult).toHaveBeenLastCalledWith(next)
    },
)
