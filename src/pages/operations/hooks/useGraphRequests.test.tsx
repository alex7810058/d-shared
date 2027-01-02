import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {beforeEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'

import type {GraphResponse} from '../api/graph-request-repository'
import type {GraphRequest} from '../model/calculations-graph'
import {
    makeAcousticSeriesResponse,
    makeAssembly,
    makeCapabilities,
    makeDspResponse,
    makeEntry,
    makeVisualizationResponse,
} from '../Tests/fixtures'
import {useGraphRequests, type UseGraphRequestsContext} from './useGraphRequests'

const executeGraphRequest = vi.hoisted(() =>
    vi.fn<(request: GraphRequest, signal?: AbortSignal) => Promise<GraphResponse>>(),
)

vi.mock('../api/graph-request-repository', () => ({executeGraphRequest}))

beforeEach(() => {
    executeGraphRequest.mockReset()
    executeGraphRequest.mockImplementation(async (request) => {
        if (request.kind === 'series') {
            return {kind: 'series', data: makeAcousticSeriesResponse()}
        }
        if (request.kind === 'visualization') {
            return {kind: 'visualization', data: makeVisualizationResponse()}
        }
        return {kind: 'dsp', data: makeDspResponse()}
    })
    useSessionStore.setState({user: null, sessionId: null})
})

function setup(overrides: Partial<UseGraphRequestsContext> = {}) {
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    const context: UseGraphRequestsContext = {
        uid: 1407,
        unitId: 'DV8',
        selectedEntry: makeEntry(),
        selectedAssembly: null,
        capabilities: {...makeCapabilities(), error: null},
        ...overrides,
    }
    return renderHook((props: UseGraphRequestsContext) => useGraphRequests(props), {
        initialProps: context,
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
}

test('display type automatically запускает независимые запросы двух слотов', async () => {
    const {result} = setup()
    expect(executeGraphRequest).not.toHaveBeenCalled()

    act(() => result.current.changeDisplayType(1, 'signal'))
    await waitFor(() => expect(executeGraphRequest).toHaveBeenCalledTimes(1))
    expect(executeGraphRequest.mock.calls[0]?.[0]).toMatchObject({
        kind: 'series',
        method: 'getAcousticSeries',
    })

    act(() => result.current.changeDisplayType(2, 'spectrum'))
    await waitFor(() => expect(executeGraphRequest).toHaveBeenCalledTimes(2))
    expect(executeGraphRequest.mock.calls[1]?.[0]).toMatchObject({
        kind: 'visualization',
        method: 'getDspVisualization',
        params: {kind: 'spectrum'},
    })
})

test('selected assembly маршрутизируется в runDspAssembly с expectedRevision', async () => {
    const {result} = setup({selectedAssembly: makeAssembly({id: 7, revision: 2})})

    act(() => result.current.changeDisplayType(1, 'signal'))
    await waitFor(() => expect(executeGraphRequest).toHaveBeenCalledTimes(1))

    expect(executeGraphRequest.mock.calls[0]?.[0]).toMatchObject({
        kind: 'dsp',
        method: 'runDspAssembly',
        params: {
            assemblyId: 7,
            expectedRevision: 2,
            display: {kind: 'signal', options: {}},
        },
    })
})

test('пока capabilities не загружены, graph request не выполняется', () => {
    const {result} = setup({
        capabilities: {...makeCapabilities({loaded: false}), error: null},
    })

    act(() => result.current.changeDisplayType(1, 'signal'))

    expect(executeGraphRequest).not.toHaveBeenCalled()
    expect(result.current.pending1).toBe(true)
})
