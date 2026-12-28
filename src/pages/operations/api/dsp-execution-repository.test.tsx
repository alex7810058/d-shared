import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {expect, test, vi} from 'vitest'

import {useDspRun} from '../hooks/useDspExecution'
import {CHUNK_SIZE} from './api-constants'
import {getDspResultSeries, runDspAssembly} from './dsp-execution-repository'

const request = vi.hoisted(() =>
    vi.fn<
        (
            command: {data: {offset: number; count: number}},
            parse: (data: unknown) => unknown,
        ) => Promise<unknown>
    >(),
)
vi.mock('@/shared/api', async () => ({
    ...(await import('@/shared/api/api-ifaces')),
    diezApi: {request},
}))

const result = {uid: 5, runId: 'run', resultIndex: 0, axis: {origin: 0, step: 1, unit: 'Hz'}}
const input = {uid: 5, unitId: 'A', assemblyId: 1, expectedRevision: 1, entries: []}
const blocked = {
    ...input,
    status: 'BLOCKED',
    runId: null,
    expiresAt: null,
    results: [],
    failures: [{sourceIndex: null, processorId: 'Phase', stepIndex: 0, reason: 'Нет фазы'}],
}

test('при полном отказе Hub возвращает причины без идентификатора запуска', async () => {
    request.mockImplementationOnce(async (_, parse) => parse(blocked))
    await expect(runDspAssembly(input)).resolves.toMatchObject(blocked)
})

test('для успешного результата идентификатор запуска обязателен', async () => {
    request.mockImplementationOnce(async (_, parse) =>
        parse({...blocked, status: 'PARTIAL', results: [result]}),
    )
    await expect(runDspAssembly(input)).rejects.toThrow('runId')
})

test('отклоняет ответ Hub без метаданных ряда', async () => {
    request.mockImplementationOnce(async (_, parse) =>
        parse({...blocked, status: 'PARTIAL', runId: 'run', results: [null]}),
    )
    await expect(runDspAssembly(input)).rejects.toThrow('результат')
})

function chunk(totalSampleCount: number, offset: number, requested: number) {
    const count = Math.min(requested, totalSampleCount - offset)
    const bytes = Buffer.alloc(count * 8)
    for (let i = 0; i < count; i++) bytes.writeDoubleLE(offset + i + 0.5, i * 8)
    return {
        ...result,
        component: 'values',
        offset,
        count,
        totalSampleCount,
        hasMore: offset + count < totalSampleCount,
        encoding: 'float64le-base64',
        payloadSha256: 'A'.repeat(64),
        payloadBase64: bytes.toString('base64'),
    }
}

test.each([1, 1024, 1601, CHUNK_SIZE - 1, CHUNK_SIZE, CHUNK_SIZE + 1, CHUNK_SIZE * 2])(
    'читает все отсчёты результата длиной %i',
    async (total) => {
        request.mockImplementation(async ({data}, parse) =>
            parse(chunk(total, data.offset, data.count)),
        )
        const {amplitudes} = await getDspResultSeries(result)
        expect(amplitudes).toHaveLength(total)
        expect(amplitudes[0]).toBe(0.5)
        expect(amplitudes.at(-1)).toBe(total - 0.5)
    },
)

test.each([
    {count: CHUNK_SIZE - 1},
    {hasMore: true},
    {offset: 1},
    {resultIndex: 2},
    {totalSampleCount: 131073, hasMore: true},
])('отклоняет несогласованную часть ряда %o', async (invalid) => {
    request
        .mockClear()
        .mockImplementationOnce(async (_, parse) =>
            parse({...chunk(CHUNK_SIZE, 0, CHUNK_SIZE), ...invalid}),
        )
    await expect(getDspResultSeries(result)).rejects.toThrow('Части ряда не согласованы')
    expect(request).toHaveBeenCalledTimes(1)
})

function renderRun() {
    const client = new QueryClient()
    return {
        ...renderHook(useDspRun, {
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        }),
        client,
    }
}

test('заблокированный запуск не занимает место в кэше и не требует освобождения', async () => {
    request.mockClear().mockImplementationOnce(async (_, parse) => parse(blocked))
    const {result, unmount, client} = renderRun()
    const reset = result.current.reset
    act(() => result.current.mutate(input))
    await waitFor(() => expect(result.current.data?.status).toBe('BLOCKED'))
    expect(result.current.reset).toBe(reset)
    expect(client.getQueryCache().getAll()).toHaveLength(0)
    unmount()
    expect(request).toHaveBeenCalledTimes(1)
})

test('освобождает запоздавший результат после сброса', async () => {
    let resolve!: () => void
    const pending = new Promise<void>((done) => {
        resolve = done
    })
    request
        .mockClear()
        .mockImplementationOnce(async (_, parse) => {
            await pending
            return parse({...blocked, status: 'PARTIAL', runId: result.runId, results: [result]})
        })
        .mockImplementationOnce(async (_, parse) => parse({runId: result.runId, released: true}))
    const run = renderRun()
    act(() => run.result.current.mutate(input))
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    act(() => {
        run.result.current.reset()
    })
    resolve()
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2))
    expect(request.mock.calls[1]?.[0].data).toEqual({uid: result.uid, runId: result.runId})
    run.unmount()
})
