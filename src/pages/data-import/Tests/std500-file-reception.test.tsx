import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import type {ReactNode} from 'react'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {receiveStdFile} from '../api/std-file-reception'
import {useStd500Reception} from '../hooks/useStd500Reception'

vi.mock('../api/std-file-reception', () => ({
    receiveStdFile: vi.fn<() => Promise<{hubUid: string; snapshotSha256: string}>>(),
}))

const source = {hubUid: '6a8ee646-c44e-4576-ad89-d09950b50016', snapshotSha256: 'A'.repeat(64)}
const record = {recordId: '1', aggregateName: null, fulcrumNo: 0, rms: 9.5}
const address = {uid: 12, pointNo: 3, directionCode: 4}
const target = {...address, unitId: 'АГР-500'}
const requests: {method: string; data?: unknown}[] = []
const actions = () => requests.map(({data}) => (data as {action: string}).action)

beforeEach(() => {
    requests.length = 0
    vi.mocked(receiveStdFile).mockResolvedValue(source)
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, read) => {
        requests.push(request)
        const {action} = request.data as {action: string}
        return read(
            action === 'view'
                ? {isSuccess: true, points: [record], nextOffset: null}
                : {
                      isSuccess: true,
                      conflict: false,
                      planSha256: action === 'advance' ? null : source.snapshotSha256,
                      persistencePerformed: action === 'save',
                      resolvedTarget: action === 'advance' ? null : target,
                      reason: 'Укажите агрегат, опору и направление.',
                  },
        )
    })
})

afterEach(() => vi.restoreAllMocks())

function setup() {
    const client = new QueryClient()
    return renderHook(() => useStd500Reception(true, false, false), {
        wrapper: ({children}: {children: ReactNode}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
}

test('файл СТД-500 открывается без прибора, неизвестную запись можно распаковать после назначения', async () => {
    const {result} = setup()
    const file = new File([new Uint8Array(414)], '500.std')
    await act(() => result.current.loadFile(file))
    expect(receiveStdFile).toHaveBeenCalledWith('STD500', file, expect.any(Function))
    expect(actions()).toEqual(['view'])
    expect(result.current.fileName).toBe('500.std')
    expect(result.current.staged.autoUnpack).toBe(false)

    act(() => result.current.openView?.())
    expect(result.current.staged.view?.batch.points).toEqual([record])
    act(() => result.current.staged.close())
    await act(async () => result.current.openUnpack?.())
    expect(actions()).toEqual(['view', 'advance'])
    expect(result.current.staged.view?.review?.resolvedTarget).toBeNull()
    await act(() => result.current.staged.editCurrent(address))
    expect(result.current.staged.view?.review?.resolvedTarget).toEqual(target)
    await act(() => result.current.staged.decideCurrent('save'))
    expect(actions()).toEqual(['view', 'advance', 'inspect', 'save'])
    expect(requests.map(({method}) => method)).toEqual(
        requests.map(() => apiMethods.std500FileReceptionDecideRequest),
    )
    expect(requests.at(-1)?.data).toEqual({
        ...source,
        recordId: '1',
        action: 'save',
        planSha256: source.snapshotSha256,
        target: address,
    })
    expect(result.current.openUnpack).toBeUndefined()
})

test('при ошибке нового файла предыдущая распаковка недоступна', async () => {
    const {result} = setup()
    await act(() => result.current.loadFile(new File([new Uint8Array(414)], 'first.std')))
    expect(result.current.openUnpack).toBeDefined()
    vi.mocked(receiveStdFile).mockRejectedValueOnce(new Error('Файл повреждён'))
    await act(() => result.current.loadFile(new File(['broken'], 'second.std')))
    await waitFor(() => expect(result.current.fileName).toBeUndefined())
    expect(result.current.openView).toBeUndefined()
    expect(result.current.openUnpack).toBeUndefined()
    expect(actions()).toEqual(['view'])
})
