import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, expect, test, vi} from 'vitest'

import {Tabs} from '@/shared/ui/tabs'

import {makeAssembly, makeEntry} from '../../../Tests/fixtures'
import {OperationsCalculationsTab} from './OperationsCalculationsTab'

const mocks = vi.hoisted(() => {
    const refetch = () => vi.fn(async () => ({error: null}))
    return {
        selection: {
            uid: 1407,
            unitId: 'DV8',
            canonical: {error: null, errors: [], isPending: false, refetch: refetch()},
            aggregateEntries: [] as unknown[],
            entries: [] as unknown[],
            selectedKeys: new Set<string>(),
            toggle: vi.fn(),
        },
        assemblies: {
            data: [] as unknown[],
            isPending: false,
            isError: false,
            refetch: refetch(),
        },
        capabilities: {error: null, refetch: refetch()},
        graphs: {
            displayType1: 'none',
            displayType2: 'none',
            changeDisplayType: vi.fn(),
            refreshGraphs: vi.fn(async () => {}),
            isPending: false,
            pending1: false,
            pending2: false,
            error1: null as Error | null,
            error2: null as Error | null,
            stateInfo: {
                status: null,
                runId: null,
                cacheRetained: null,
                saveSupported: null,
                failuresCount: null,
                displayStatus: null,
                displayReason: null,
            },
            graph1: {graphData: null, yLabel: 'Амплитуда', error: null},
            graph2: {graphData: null, yLabel: 'Амплитуда', error: null},
            context: null as unknown,
        },
    }
})

vi.mock('../../../hooks/useCalculationSelection', () => ({
    useCalculationSelection: () => mocks.selection,
}))
vi.mock('../../../hooks/useAssemblies', () => ({
    useAssemblies: () => mocks.assemblies,
}))
vi.mock('../../../hooks/useCapabilities', () => ({
    useCapabilities: () => mocks.capabilities,
}))
vi.mock('../../../hooks/useGraphRequests', () => ({
    useGraphRequests: (context: unknown) => {
        mocks.graphs.context = context
        return mocks.graphs
    },
}))
vi.mock('./CalculationsToolbar', () => ({CalculationsToolbar: () => null}))
vi.mock('./CalculationsGraphPanel', () => ({CalculationsGraphPanel: () => null}))

beforeEach(() => {
    vi.clearAllMocks()
    const entry = makeEntry()
    mocks.selection.entries = [entry]
    mocks.selection.aggregateEntries = [entry]
    mocks.selection.selectedKeys = new Set<string>()
    mocks.selection.canonical.error = null
    mocks.selection.canonical.errors = []
    mocks.assemblies.data = [makeAssembly({id: 7, name: 'Фильтр'})]
    mocks.assemblies.isPending = false
    mocks.assemblies.isError = false
    mocks.capabilities.error = null
    mocks.graphs.error1 = null
    mocks.graphs.error2 = null
    mocks.graphs.context = null
})

function renderTab() {
    const user = userEvent.setup()
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Tabs defaultValue="calculations">
                <OperationsCalculationsTab />
            </Tabs>
        </QueryClientProvider>,
    )
    return {user}
}

test('выбор acoustic row и assembly передаётся в graph requests', async () => {
    const {user} = renderTab()

    await user.click(screen.getByRole('button', {name: /01:/}))
    expect(mocks.graphs.context).toMatchObject({selectedEntry: {key: 'entry-995'}})

    await user.click(await screen.findByRole('checkbox', {name: 'Выбрать сборку Фильтр'}))
    expect(mocks.graphs.context).toMatchObject({selectedAssembly: {id: 7}})
})

test('explicit retry перечитывает capabilities, canonical и assemblies', async () => {
    mocks.graphs.error1 = new Error('graph failed')
    const {user} = renderTab()

    await user.click(await screen.findByRole('button', {name: 'Перечитать и повторить'}))

    await waitFor(() => expect(mocks.graphs.refreshGraphs).toHaveBeenCalledTimes(1))
    expect(mocks.capabilities.refetch).toHaveBeenCalledTimes(1)
    expect(mocks.selection.canonical.refetch).toHaveBeenCalledTimes(1)
    expect(mocks.assemblies.refetch).toHaveBeenCalledTimes(1)
})

test('unsupported assembly недоступен для выбора', async () => {
    mocks.assemblies.data = [
        makeAssembly({id: 8, name: 'Blocked', configurationSupported: false}),
    ]
    const {user} = renderTab()
    const checkbox = await screen.findByRole('checkbox', {name: 'Выбрать сборку Blocked'})

    expect(checkbox).toBeDisabled()
    await user.click(checkbox)
    expect(mocks.graphs.context).toMatchObject({selectedAssembly: null})
})
