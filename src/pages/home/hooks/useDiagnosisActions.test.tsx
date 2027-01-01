import {MutationCache, QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {setInstallVibration} from '@/entities/application-settings'
import {diagnosisRepository} from '@/entities/diagnosis'
import {useSessionStore} from '@/entities/session'

import {launchDiagnosis} from '../api/diagnosis-launch-repository'
import {getMeasurementDates} from '../api/measurement-dates-repository'
import {diagnosisToastId, showDiagnosisPreparation} from './diagnosis-notification'
import {useDiagnosisActions} from './useDiagnosisActions'

vi.mock('@/entities/route', () => ({
    getDiagnosticRoute: () => 7001,
    resolveDiagnosisRoute: async () => 7001,
}))
vi.mock('@/entities/diagnosis', () => ({
    diagnosisRepository: {getHistory: vi.fn<typeof diagnosisRepository.getHistory>()},
}))
vi.mock('../api/measurement-dates-repository')
vi.mock('../api/diagnosis-launch-repository')

afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
    toast.dismiss()
    setInstallVibration(null, false)
    useSessionStore.setState({user: null, sessionId: null})
})

const date = '2026-04-08T10:16:26.123456Z'
const page = {dates: [date], latestCandidateDate: date, nextBefore: undefined}

function openUnit(client: QueryClient, uid: number) {
    return renderHook(() => useDiagnosisActions(uid, true), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
}

test.each(['даты', 'история'])(
    'после смены оператора задержанный ответ (%s) не начинает установку и расчёт',
    async (stage) => {
        const sessionId = Symbol()
        const user = {id: 42, login: 'operator', name: 'Оператор'}
        useSessionStore.setState({user, sessionId})
        setInstallVibration(sessionId, true)
        const dates = vi.mocked(getMeasurementDates).mockResolvedValue(page)
        const history = vi.mocked(diagnosisRepository.getHistory).mockResolvedValue([])
        const client = new QueryClient()
        const {result, unmount} = openUnit(client, 8)
        await waitFor(() => expect(result.current.measurements.isSuccess).toBe(true))
        let release!: () => void
        const waiting = new Promise<void>((resolve) => {
            release = resolve
        })
        if (stage === 'даты') dates.mockReturnValueOnce(waiting.then(() => page))
        else history.mockReturnValueOnce(waiting.then(() => []))
        let pending!: Promise<void>
        act(() => {
            pending = result.current.requestDiagnosis(stage === 'даты' ? undefined : date)
        })
        expect(dates).toHaveBeenCalledTimes(stage === 'даты' ? 2 : 1)
        expect(history.mock.calls).toEqual(stage === 'даты' ? [] : [[8, date, 7001]])
        unmount()
        useSessionStore.setState({user: {...user, id: 43}, sessionId: Symbol()})
        await act(async () => {
            release()
            await pending
        })
        expect(history).toHaveBeenCalledTimes(stage === 'даты' ? 0 : 1)
        expect(launchDiagnosis).not.toHaveBeenCalled()
    },
)

test.each([
    {next: 8, expected: [[8, false]]},
    {
        next: 9,
        expected: [
            [9, false],
            [8, true],
        ],
    },
    {next: null, expected: [[8, true]]},
])('ответ истории после ухода в настройки и нового выбора ($next)', async ({next, expected}) => {
    const sessionId = Symbol()
    useSessionStore.setState({user: {id: 42, login: 'test', name: 'Оператор'}, sessionId})
    setInstallVibration(sessionId, true)
    vi.mocked(getMeasurementDates).mockResolvedValue(page)
    let answer!: () => void
    const history = new Promise<[]>((resolve) => {
        answer = () => resolve([])
    })
    vi.mocked(diagnosisRepository.getHistory).mockReturnValueOnce(history).mockResolvedValue([])
    let finish!: () => void
    const launch = vi.mocked(launchDiagnosis).mockReturnValue(
        new Promise<void>((resolve) => {
            finish = resolve
        }),
    )
    const client = new QueryClient()
    const first = openUnit(client, 8)
    await waitFor(() => expect(first.result.current.measurements.isSuccess).toBe(true))
    let pending!: Promise<void>
    act(() => {
        pending = first.result.current.requestDiagnosis(date)
    })
    first.unmount()
    setInstallVibration(sessionId, false)
    const second = openUnit(client, next ?? 8)
    await waitFor(() => expect(second.result.current.measurements.isSuccess).toBe(true))
    if (next) await act(() => second.result.current.requestDiagnosis(date))
    const dismiss = vi.spyOn(toast, 'dismiss')
    await act(async () => {
        answer()
        await pending
    })
    const requests = launch.mock.calls.map(([uid, , options]) => [uid, options?.installVibration])
    await act(async () => finish())
    expect(requests).toEqual(expected)
    expect(dismiss).not.toHaveBeenCalledWith(diagnosisToastId(8))
})

test('выход после проверки истории закрывает подготовку, запоздалая команда не стирает новую', async () => {
    useSessionStore.setState({user: {id: 42, login: 'test', name: 'Оператор'}, sessionId: Symbol()})
    vi.mocked(getMeasurementDates).mockResolvedValue(page)
    vi.mocked(diagnosisRepository.getHistory).mockResolvedValue([])
    let resume!: () => void
    const waiting = new Promise<void>((resolve) => {
        resume = resolve
    })
    const client = new QueryClient({mutationCache: new MutationCache({onMutate: () => waiting})})
    const {result} = openUnit(client, 8)
    await waitFor(() => expect(result.current.measurements.isSuccess).toBe(true))
    const dismiss = vi.spyOn(toast, 'dismiss')
    await act(() => result.current.requestDiagnosis(date))
    act(() => useSessionStore.setState({sessionId: Symbol()}))
    expect(dismiss).toHaveBeenCalledExactlyOnceWith(diagnosisToastId(8))
    showDiagnosisPreparation(8)
    await act(async () => resume())
    await waitFor(() => expect(result.current.pending).toBe(false))
    expect(dismiss).toHaveBeenCalledOnce()
    expect(launchDiagnosis).not.toHaveBeenCalled()
})
