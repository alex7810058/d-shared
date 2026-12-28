import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, expect, test, vi} from 'vitest'

import type {SpectraEntry} from '@/features/measurement-selection'
import {Tabs} from '@/shared/ui/tabs'

import type {DspRunParams} from '../../../hooks/useDspExecution'
import {useOperationsAcousticsSelection} from '../../../hooks/useOperationsAcousticsSelection'
import {OperationsCalculationsTab} from './OperationsCalculationsTab'

const dsp = vi.hoisted(() => ({
    runDspAssembly: vi.fn<(params: DspRunParams) => Promise<unknown>>(),
    releaseDspResult: vi.fn<(params: {uid: number; runId: string}) => Promise<void>>(),
    getDspResultSeries: vi.fn<() => Promise<null>>(),
}))
vi.mock('../../../api/dsp-execution-repository', () => dsp)
vi.mock('../../../api/assembly-repository', () => ({
    assemblyRepository: {
        getDspAssemblies: async () => ({assemblies: [{id: 5, revision: 3, name: 'Фильтр'}]}),
    },
}))
vi.mock('../../../api/acoustic-series-repository', () => ({readOperationsSeries: async () => null}))
vi.mock('@/features/equipment-tree', () => ({
    useEquipmentSelection: () => ({selected: {kind: 'unit', sourceId: 7, unitId: 'насос'}}),
}))

function entry(pointNo: number): SpectraEntry {
    return {
        source: 'archive',
        key: String(pointNo),
        aggregateName: 'Насос',
        uid: 7,
        period: {
            source: 'archive',
            ts: '2026-11-18T10:00:00Z',
            objectIdKnown: false,
            objectId: null,
        },
        recordKind: 'vector',
        recordId: pointNo,
        pointNo,
        sourcePointNo: pointNo,
        direction: 2,
        devType: 7,
        acsType: 2,
        acsMode: 1,
        units: 2,
        scale: 0,
        upperFreq: 100,
        lowHigh: 0,
        sourceComment: '',
        value: null,
    }
}

beforeEach(() => {
    vi.clearAllMocks()
    dsp.runDspAssembly.mockResolvedValue({
        uid: 7,
        unitId: 'насос',
        status: 'BLOCKED',
        runId: null,
        expiresAt: null,
        sourceCount: 1,
        resultCount: 0,
        results: [],
        failures: [
            {
                sourceIndex: null,
                processorId: 'Filter',
                stepIndex: 0,
                reason: 'Нет параметров фильтра',
            },
        ],
    })
    useOperationsAcousticsSelection.setState({
        ...useOperationsAcousticsSelection.getInitialState(),
        entries: [entry(1), entry(2), {...entry(3), uid: 8}],
    })
})

async function renderCalculations() {
    const user = userEvent.setup()
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Tabs defaultValue="calculations">
                <OperationsCalculationsTab />
            </Tabs>
        </QueryClientProvider>,
    )
    const assembly = await screen.findByRole('checkbox', {name: 'Фильтр'})
    return {user, assembly}
}

test('запуск требует выбора и обрабатывает только отмеченные записи текущего агрегата', async () => {
    const {user, assembly} = await renderCalculations()
    await user.click(assembly)
    expect(dsp.runDspAssembly).not.toHaveBeenCalled()
    await user.click(screen.getByRole('checkbox', {name: /Отметить 02/}))
    await user.click(assembly)
    await waitFor(() =>
        expect(dsp.runDspAssembly).toHaveBeenCalledWith(
            expect.objectContaining({uid: 7, entries: [entry(2)]}),
        ),
    )
})

test('показывает причину блокировки даже до выбора графика и без идентификатора расчёта', async () => {
    const {user, assembly} = await renderCalculations()
    await user.click(screen.getByRole('checkbox', {name: /Отметить 02/}))
    await user.click(assembly)
    expect(await screen.findByText('Заблокировано')).toBeInTheDocument()
    expect(screen.getByText('Нет параметров фильтра')).toBeInTheDocument()
    expect(dsp.getDspResultSeries).not.toHaveBeenCalled()
})

test('после удаления записи сбрасывает расчёт, сохраняя отметки остальных записей', async () => {
    const {user, assembly} = await renderCalculations()
    await user.click(screen.getByRole('checkbox', {name: 'Выбрать все'}))
    await user.click(assembly)
    expect(await screen.findByText('Заблокировано')).toBeInTheDocument()
    expect(dsp.runDspAssembly).toHaveBeenCalledWith(
        expect.objectContaining({entries: [entry(1), entry(2)]}),
    )
    await user.click(screen.getByRole('button', {name: /Удалить 01/}))
    expect(screen.queryByText('Нет параметров фильтра')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', {name: /Отметить 02/})).toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'Фильтр'})).not.toBeChecked()
})

test('изменение отметок сбрасывает предыдущий результат и освобождает его на сервере', async () => {
    dsp.runDspAssembly.mockResolvedValueOnce({
        uid: 7,
        unitId: 'насос',
        status: 'PREVIEW_READY',
        runId: 'previous',
        sourceCount: 1,
        resultCount: 1,
        results: [{resultIndex: 0, axis: {unit: 'Hz', step: 1, origin: 0}}],
        failures: [],
    })
    dsp.getDspResultSeries.mockResolvedValue(null)
    const {user, assembly} = await renderCalculations()
    await user.click(screen.getByRole('checkbox', {name: /Отметить 01/}))
    await user.click(assembly)
    expect(await screen.findByText('Готово')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', {name: /Отметить 02/}))
    expect(screen.queryByText('Готово')).not.toBeInTheDocument()
    expect(assembly).not.toBeChecked()
    await waitFor(() =>
        expect(dsp.releaseDspResult).toHaveBeenCalledWith({uid: 7, runId: 'previous'}),
    )
})
