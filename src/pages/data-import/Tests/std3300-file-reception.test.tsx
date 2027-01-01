import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render, renderHook, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type {ReactNode} from 'react'
import {afterEach, expect, test, vi} from 'vitest'

import {defaultHierarchy, saveApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {apiMethods, diezApi} from '@/shared/api'

import {receiveStdFile} from '../api/std-file-reception'
import {useStd3300DeviceReception} from '../hooks/useStd3300DeviceReception'
import {useStd3300ReceptionPacket} from '../hooks/useStd3300ReceptionPacket'
import {Std3300ReceptionPanel} from '../ui/Std3300ReceptionPanel'

vi.mock('../api/std-file-reception', () => ({
    receiveStdFile:
        vi.fn<
            (family: 'STD3300', file: File, isCurrent: () => boolean) => Promise<typeof staged>
        >(),
}))

const batchId = '93b1a2e3-7ace-4d06-84ae-a08d25f4ad8e'
const staged = {
    hubUid: '6a8ee646-c44e-4576-ad89-d09950b50016',
    snapshotSha256: 'A'.repeat(64),
    packet: {
        batchId,
        recordCount: 1,
        partCount: 1,
        expiresAt: '2026-12-09T10:00:00Z',
    },
}

afterEach(() => {
    vi.resetAllMocks()
    vi.restoreAllMocks()
})

function setup() {
    const client = new QueryClient()
    return renderHook(() => useStd3300ReceptionPacket(undefined, undefined, false, false), {
        wrapper: ({children}: {children: ReactNode}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
}

function OfflineReception() {
    const packet = useStd3300ReceptionPacket(undefined, undefined, false, false)
    const reception = useStd3300DeviceReception(undefined, undefined, true, {
        supported: false,
        usePacket: false,
        replaceArchive: false,
        startReception: packet.startReception,
        onReceived: packet.onReceived,
    })
    return (
        <Std3300ReceptionPanel
            model={{std3300Connection: null}}
            reception={reception}
            packet={packet}
            fileReceptionSupported
        />
    )
}

test('файл СТД-3300 открывается без прибора, архив записывается только при распаковке', async () => {
    vi.mocked(receiveStdFile).mockResolvedValue(staged)
    const actions: string[] = []
    const previewRequests: unknown[] = []
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, read) => {
        if (request.method === apiMethods.std3300ReceptionPreviewPageRequest) {
            actions.push('preview')
            previewRequests.push(request.data)
            return read({
                token: batchId,
                recordCount: 1,
                offset: 0,
                records: [
                    {
                        sourceUnitId: 'Насос',
                        pointNo: 3,
                        acsType: 3,
                        acsMode: 29,
                        direction: 1,
                        units: 2,
                        scale: 0,
                        input: 0,
                        size: 1,
                        upperFreq: 800,
                        filterFreq: 1,
                        numAvg: 2,
                        gainCode: 0,
                        deviceCivilTime: '2025-12-09T12:00:00.000',
                    },
                ],
            })
        }
        expect(request.method).toBe(apiMethods.std3300ReceptionUnpackRequest)
        const {action} = request.data as {action: string}
        actions.push(action)
        const applied = action === 'applyInteractive'
        return read({
            batchId,
            recordIndex: 0,
            status: applied ? 'saved' : 'ready',
            writePerformed: applied,
            reasons: [],
        })
    })
    const user = userEvent.setup()
    render(
        <QueryClientProvider client={new QueryClient()}>
            <OfflineReception />
        </QueryClientProvider>,
    )
    expect(screen.getByRole('button', {name: 'Приём'})).toBeDisabled()
    await user.click(screen.getByRole('combobox', {name: 'Данные'}))
    await user.click(await screen.findByRole('option', {name: 'Файл'}))
    expect(screen.getByRole('button', {name: 'Приём'})).toBeEnabled()
    expect(screen.getByRole('button', {name: 'Распаковка'})).toBeDisabled()
    expect(screen.getByRole('checkbox', {name: 'Интерактивность'})).toBeEnabled()
    expect(screen.getByRole('checkbox', {name: 'Пошаговая распаковка'})).toBeEnabled()
    expect(screen.queryByRole('checkbox', {name: 'Автораспаковка'})).not.toBeInTheDocument()
    const file = new File(['legacy'], '3300.std')
    await user.upload(screen.getByLabelText('Файл измерений СТД-3300'), file)
    expect(await screen.findByText('3300.std')).toBeInTheDocument()
    expect(receiveStdFile).toHaveBeenCalledWith('STD3300', file, expect.any(Function))
    expect(actions).toEqual([])

    await user.click(screen.getByRole('button', {name: 'Просмотр'}))
    const preview = await screen.findByRole('dialog', {name: 'Просмотр упакованных записей'})
    expect(await within(preview).findByText('2025-12-09 12:00:00.000')).toBeInTheDocument()
    const previous = useSessionStore.getState().user
    const operator = {id: 925, name: 'Оператор', login: 'test'}
    try {
        act(() => {
            useSessionStore.setState({user: operator})
            saveApplicationSettings(operator.id, {
                hierarchy: {...defaultHierarchy, unit: 'механизм'},
            })
        })
        expect(within(preview).getByRole('combobox', {name: 'механизм'})).toHaveTextContent('Насос')
        expect(within(preview).getByText('По механизмам')).toBeInTheDocument()
        expect(within(preview).getByText('механизм', {selector: 'dt'})).toBeInTheDocument()
        act(() => {
            saveApplicationSettings(operator.id, {hierarchy: {...defaultHierarchy, unit: ''}})
        })
        expect(within(preview).getByRole('combobox', {name: 'Агрегаты'})).toBeEnabled()
        expect(within(preview).queryByText('Агрегат', {selector: 'dt'})).not.toBeInTheDocument()
    } finally {
        act(() => {
            saveApplicationSettings(operator.id, {hierarchy: defaultHierarchy})
            useSessionStore.setState({user: previous})
        })
    }
    await user.click(within(preview).getByRole('button', {name: 'Закрыть'}))
    expect(actions).toEqual(['preview'])

    await user.click(screen.getByRole('button', {name: 'Распаковка'}))
    await waitFor(() =>
        expect(actions).toEqual(['preview', 'preview', 'inspectInteractive', 'applyInteractive']),
    )
    expect(previewRequests).toEqual([
        {batchId, offset: 0},
        {batchId, offset: 0},
    ])
})

test('ошибка чтения нового файла СТД-3300 сбрасывает предыдущую распаковку', async () => {
    vi.mocked(receiveStdFile)
        .mockResolvedValueOnce(staged)
        .mockRejectedValueOnce(new Error('Файл повреждён'))
    const {result} = setup()
    await act(() => result.current.loadFile(new File(['legacy'], 'first.std')))
    expect(result.current.canUnpack).toBe(true)
    await act(() => result.current.loadFile(new File(['broken'], 'bad.std')))
    expect(result.current.canUnpack).toBe(false)
    expect(result.current.filePreview).toBeUndefined()
})
