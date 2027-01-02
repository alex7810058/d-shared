import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'

import {assemblyRepository} from '../api/assembly-repository'
import {makeAssembly} from '../Tests/fixtures'
import {useOperationsAssemblies} from './useOperationsAssemblies'

const assembliesMock = vi.hoisted(() => ({data: [] as unknown[]}))

vi.mock('./useAssemblies.ts', () => ({
    useAssemblies: () => ({data: assembliesMock.data, isPending: false, isError: false}),
}))

vi.mock('sonner', () => ({
    toast: {success: vi.fn(), error: vi.fn(), info: vi.fn()},
}))

beforeEach(() => {
    useSessionStore.setState({user: null, sessionId: null})
    assembliesMock.data = [
        makeAssembly({
            id: 1,
            revision: 1,
            steps: [{processorId: 'Test', parameters: {x: 1}}],
        }),
    ]
})

afterEach(() => {
    vi.restoreAllMocks()
    assembliesMock.data = []
})

function setup() {
    const client = new QueryClient({
        defaultOptions: {queries: {retry: false}, mutations: {retry: false}},
    })
    const rendered = renderHook(useOperationsAssemblies, {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    act(() => rendered.result.current.setSelectedId(1))
    return rendered
}

test('updateStep использует последний черновик и saveSteps отправляет exact revision', async () => {
    const update = vi
        .spyOn(assemblyRepository, 'updateDspAssembly')
        .mockResolvedValue(makeAssembly({id: 1, revision: 2}))
    const {result} = setup()

    act(() => result.current.updateStep(0, {x: 2}))
    act(() => result.current.updateStep(0, {x: 3}))
    expect(result.current.draftSteps[0]?.parameters.x).toBe(3)

    act(() => result.current.saveSteps())
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(update.mock.calls[0]?.[0]).toMatchObject({
        id: 1,
        expectedRevision: 1,
        steps: [{processorId: 'Test', parameters: {x: 3}}],
    })
})

test('ошибка сохранения оставляет черновик доступным для правки', async () => {
    const update = vi
        .spyOn(assemblyRepository, 'updateDspAssembly')
        .mockRejectedValue(new Error('Ошибка записи'))
    const {result} = setup()

    act(() => result.current.updateStep(0, {x: 2}))
    act(() => result.current.saveSteps())
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(result.current.savingSteps).toBe(false))

    expect(result.current.draftSteps[0]?.parameters.x).toBe(2)
    act(() => result.current.updateStep(0, {x: 3}))
    expect(result.current.draftSteps[0]?.parameters.x).toBe(3)
})
