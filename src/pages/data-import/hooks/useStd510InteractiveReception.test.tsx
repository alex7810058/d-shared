import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import type {ReactNode} from 'react'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {queryKeys} from '@/shared/api'

import {useStd510InteractiveReception} from './useStd510InteractiveReception'

const mocks = vi.hoisted(() => ({
    inventory: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
    capture: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
    exportFile: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
    discover:
        vi.fn<
            () => Promise<{ready: boolean; hubUid: string; automaticUnpackSupported?: boolean}>
        >(),
    command: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}))
vi.mock('../api/std510-physical-reception', () => ({std510PhysicalReception: mocks}))
vi.mock('../api/std510-legacy-unpack', () => ({std510LegacyUnpack: mocks.command}))
vi.mock('../api/std510-hub-discovery', () => ({
    discoverStd510: mocks.discover,
}))
vi.mock('./useStdUsbDiscovery', () => ({waitForStdUsbDiscovery: async () => {}}))
const snapshot = 'a'.repeat(64)
const report = (status: string, revision: number, databaseWrite = false) => ({
    status,
    revision,
    databaseWrite,
    measurementCount: 2,
    savedCount: databaseWrite ? 1 : 0,
    sourceReadStatus: 'CAPTURE_COMPLETE',
    unassignedFrameCount: 0,
    excludedFrames: [],
})

function setup() {
    const client = new QueryClient({defaultOptions: {mutations: {retry: false}}})
    const hook = renderHook(() => useStd510InteractiveReception(true), {
        wrapper: ({children}: {children: ReactNode}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    return {...hook, client}
}

beforeEach(() => {
    vi.resetAllMocks()
    mocks.discover.mockResolvedValue({ready: true, hubUid: 'hub'})
    mocks.inventory.mockResolvedValue({
        routes: [],
        unroutedPointCount: 2,
        unroutedIdentitySha256: 'd'.repeat(64),
    })
    mocks.capture.mockResolvedValue({snapshotSha256: snapshot})
})

afterEach(() => vi.unstubAllGlobals())

test('автораспаковка по HTTP запускает сеанс после чтения вне маршрута, отмена сохраняет накопленное', async () => {
    vi.stubGlobal('crypto', {getRandomValues: crypto.getRandomValues.bind(crypto)})
    const {result, client} = setup()
    const key = queryKeys.home.acousticPeriods(12, 'from', 'till')
    client.setQueryData(key, [])
    mocks.command
        .mockResolvedValueOnce(report('AWAITING_RECORD', 1))
        .mockResolvedValueOnce(report('CANCELLED', 2, true))
        .mockResolvedValueOnce(report('AWAITING_RECORD', 3))
    act(() => result.current.open())
    await waitFor(() => expect(result.current.session).not.toBeNull())
    act(() => result.current.capture([], true))
    await waitFor(() => expect(result.current.session?.report?.status).toBe('AWAITING_RECORD'))
    expect(mocks.capture).toHaveBeenCalledWith('hub', [], 'd'.repeat(64), true)
    expect(mocks.command).toHaveBeenCalledWith(
        expect.objectContaining({snapshotSha256: snapshot, action: 'start', stepByStep: false}),
    )
    act(() => result.current.close())
    await waitFor(() => expect(result.current.session?.report?.status).toBe('CANCELLED'))
    expect(mocks.command).toHaveBeenLastCalledWith(
        expect.objectContaining({action: 'cancel', revision: 1}),
    )
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    expect(result.current.canUnpack).toBe(true)
    await waitFor(() => expect(result.current.busy).toBe(false))
    act(() => result.current.start())
    await waitFor(() => expect(result.current.session?.report?.revision).toBe(3))
    expect(mocks.command).toHaveBeenLastCalledWith(
        expect.objectContaining({snapshotSha256: snapshot, action: 'start'}),
    )
    expect(mocks.capture).toHaveBeenCalledTimes(1)
})

test('при потерянном ответе повторяет ту же команду с тем же идентификатором', async () => {
    const {result} = setup()
    mocks.command
        .mockResolvedValueOnce(report('AWAITING_RECORD', 1))
        .mockRejectedValueOnce(new Error('Связь прервана'))
        .mockResolvedValueOnce(report('AWAITING_RECORD', 2))
    act(() => result.current.open())
    await waitFor(() => expect(result.current.session).not.toBeNull())
    act(() => result.current.capture([], true))
    await waitFor(() => expect(result.current.session?.report?.revision).toBe(1))
    act(() => result.current.skip())
    await waitFor(() => expect(mocks.command).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.busy).toBe(false))
    act(() => result.current.skip())
    await waitFor(() => expect(result.current.session?.report?.revision).toBe(2))
    expect(mocks.command.mock.calls[1]).toEqual(mocks.command.mock.calls[2])
    expect(mocks.capture).toHaveBeenCalledTimes(1)
})

test('без автораспаковки просмотр читает список, а «Распаковка» запускает пошаговый режим', async () => {
    const {result} = setup()
    mocks.command
        .mockResolvedValueOnce(report('NOT_STARTED', 0))
        .mockResolvedValueOnce(report('AWAITING_RECORD', 1))
    act(() => result.current.setAutoUnpack(false))
    act(() => result.current.setStepByStep(true))
    act(() => result.current.open())
    await waitFor(() => expect(result.current.session).not.toBeNull())
    act(() => result.current.capture([], true))
    await waitFor(() => expect(result.current.canUnpack).toBe(true))
    expect(mocks.command).not.toHaveBeenCalled()
    act(() => result.current.showRecords())
    await waitFor(() => expect(result.current.session?.screen).toBe('view'))
    expect(mocks.command).toHaveBeenLastCalledWith(
        expect.objectContaining({action: 'view', offset: 0}),
    )
    act(() => result.current.close())
    act(() => result.current.start())
    await waitFor(() => expect(result.current.session?.screen).toBe('unpack'))
    expect(mocks.command).toHaveBeenLastCalledWith(
        expect.objectContaining({action: 'start', stepByStep: true}),
    )
})

test('после потери ответа сверяет актуальное состояние перед новым решением', async () => {
    const {result} = setup()
    mocks.command
        .mockResolvedValueOnce(report('AWAITING_RECORD', 1))
        .mockRejectedValueOnce(new Error('Связь прервана'))
        .mockRejectedValueOnce(new Error('STD510_LEGACY_REVISION_CHANGED'))
        .mockResolvedValueOnce(report('AWAITING_RECORD', 2))
        .mockResolvedValueOnce(report('CANCELLED', 3, true))
    act(() => result.current.open())
    await waitFor(() => expect(result.current.session).not.toBeNull())
    act(() => result.current.capture([], true))
    await waitFor(() => expect(result.current.session?.report?.revision).toBe(1))
    act(() => result.current.skip())
    await waitFor(() => expect(mocks.command).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.busy).toBe(false))
    act(() => result.current.close())
    await waitFor(() => expect(result.current.session?.report?.revision).toBe(2))
    expect(result.current.session?.screen).toBe('unpack')
    expect(mocks.command).toHaveBeenLastCalledWith(expect.objectContaining({action: 'view'}))
    act(() => result.current.close())
    await waitFor(() => expect(result.current.session?.report?.status).toBe('CANCELLED'))
    expect(mocks.command).toHaveBeenLastCalledWith(
        expect.objectContaining({action: 'cancel', revision: 2}),
    )
})

test('сохраняет файл в выбранную папку до запуска автораспаковки', async () => {
    const file = new Blob(['measurements'])
    const save = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    vi.stubGlobal('desktop', {
        pickStd510ExportFolder: async () => ({id: 'folder', path: '/measurements'}),
        saveStd510ExportFile: save,
    })
    mocks.exportFile.mockResolvedValue({blob: file, fileName: 'measurements.std'})
    mocks.command.mockResolvedValue(report('COMPLETED', 1, true))
    const {result} = setup()

    act(() => result.current.setSaveFile(true))
    await act(async () => result.current.exportFolder.pick())
    act(() => result.current.open())
    await waitFor(() => expect(result.current.session).not.toBeNull())
    act(() => result.current.capture([], true))
    await waitFor(() => expect(mocks.command).toHaveBeenCalled())

    expect(mocks.exportFile).toHaveBeenCalledWith('hub', snapshot)
    expect(save).toHaveBeenCalledWith(
        expect.objectContaining({folderId: 'folder', fileName: 'measurements.std'}),
    )
    expect(save.mock.invocationCallOrder[0]).toBeLessThan(
        mocks.command.mock.invocationCallOrder[0] ?? 0,
    )
})
test('без интерактивности автораспаковка запускает автоматический режим, даже если отмечен пошаговый', async () => {
    mocks.discover.mockResolvedValue({ready: true, hubUid: 'hub', automaticUnpackSupported: true})
    const {result} = setup()
    mocks.command.mockResolvedValue(report('COMPLETED', 1, true))
    act(() => result.current.setInteractive(false))
    act(() => result.current.setStepByStep(true))
    act(() => result.current.open())
    await waitFor(() => expect(result.current.session).not.toBeNull())
    act(() => result.current.capture([], true))
    await waitFor(() => expect(result.current.session?.report?.status).toBe('COMPLETED'))
    expect(mocks.command).toHaveBeenCalledWith(
        expect.objectContaining({action: 'start', automatic: true, stepByStep: false}),
    )
    expect(result.current.session?.screen).toBeNull()
})
