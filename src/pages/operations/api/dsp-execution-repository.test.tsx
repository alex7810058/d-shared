import {beforeEach, describe, expect, test, vi} from 'vitest'

import {apiIfaces} from '@/shared/api/api-ifaces'

import {dspSelector} from '../model/calculations'
import {
    makeDisplaySeriesItem,
    makeDspResponse,
    makeEntry,
    makeOperationsPeriod,
    makeRecord,
    testSha256,
} from '../Tests/fixtures'
import {runDspAssembly, type RunDspAssemblyInput} from './dsp-execution-repository'

const request = vi.hoisted(() =>
    vi.fn<
        (
            command: {iface: string; method: string; data: Record<string, unknown>},
            parse: (data: unknown) => unknown,
            options?: unknown,
        ) => Promise<unknown>
    >(),
)

vi.mock('@/shared/api', async () => ({
    ...(await import('@/shared/api/api-ifaces')),
    diezApi: {request},
}))

beforeEach(() => {
    request.mockReset()
})

function input(overrides: Partial<RunDspAssemblyInput> = {}): RunDspAssemblyInput {
    return {
        uid: 1407,
        unitId: 'DV8',
        assemblyId: 7,
        expectedRevision: 1,
        records: [dspSelector(makeRecord(), makeOperationsPeriod())],
        ...overrides,
    } as RunDspAssemblyInput
}

describe('runDspAssembly', () => {
    test('отправляет один inline-запрос с exact selector и display', async () => {
        request.mockImplementationOnce(async (_, parse) =>
            parse(
                makeDspResponse({
                    display: {
                        status: 'DISPLAY_READY',
                        kind: 'signal',
                        seriesCount: 1,
                        series: [makeDisplaySeriesItem()],
                    },
                }),
            ),
        )

        const response = await runDspAssembly(
            input({display: {kind: 'signal', options: {}}}),
        )

        expect(request).toHaveBeenCalledTimes(1)
        const [command, , options] = request.mock.calls[0] ?? []
        expect(command).toEqual({
            iface: apiIfaces.diaes,
            method: 'runDspAssembly',
            data: {
                uid: 1407,
                unitId: 'DV8',
                assemblyId: 7,
                expectedRevision: 1,
                resultMode: 'inline',
                records: [
                    {
                        source: 'archive',
                        recordKind: 'vector',
                        recordId: 995,
                        ts: '2026-12-10T12:58:07.000000Z',
                        objectIdKnown: false,
                        objectId: null,
                        payloadSha256: testSha256,
                    },
                ],
                display: {kind: 'signal', options: {}},
            },
        })
        expect(options).toMatchObject({timeoutMs: 150_000})
        expect(response.display?.status).toBe('DISPLAY_READY')
        expect(command?.data).not.toHaveProperty('offset')
        expect(command?.data).not.toHaveProperty('count')
    })

    test('entries с periodIndex преобразуются через исходный periods', async () => {
        const periods = [
            makeOperationsPeriod(),
            makeOperationsPeriod({ts: '2026-12-10T12:59:07.000000Z'}),
        ]
        const entry = makeEntry({period: periods[0], periodIndex: 1})
        request.mockImplementationOnce(async (_, parse) => parse(makeDspResponse()))

        await runDspAssembly(input({records: undefined, entries: [entry], periods}))

        const records = request.mock.calls[0]?.[0].data.records as Array<{ts: string}>
        expect(records[0]?.ts).toBe(periods[1]!.ts)
    })

    test('DISPLAY_BLOCKED возвращается как non-fatal response', async () => {
        request.mockImplementationOnce(async (_, parse) =>
            parse(
                makeDspResponse({
                    status: 'BLOCKED',
                    display: {status: 'DISPLAY_BLOCKED', kind: 'signal', reason: 'Нет фазы'},
                }),
            ),
        )

        await expect(runDspAssembly(input())).resolves.toMatchObject({
            status: 'BLOCKED',
            display: {status: 'DISPLAY_BLOCKED', reason: 'Нет фазы'},
        })
    })

    test.each([
        {name: 'пустые records', patch: {records: []}},
        {name: 'некорректный uid', patch: {uid: 0}},
        {name: 'отсутствует unitId', patch: {unitId: ''}},
        {name: 'отрицательная revision', patch: {expectedRevision: -1}},
    ])('отклоняет $name до запроса', async ({patch}) => {
        await expect(runDspAssembly(input(patch))).rejects.toThrow()
        expect(request).not.toHaveBeenCalled()
    })

    test('abort signal проверяется после ответа', async () => {
        const controller = new AbortController()
        request.mockImplementationOnce(async (_, parse) => parse(makeDspResponse()))
        controller.abort()

        await expect(runDspAssembly(input(), controller.signal)).rejects.toThrow()
        expect(request).toHaveBeenCalledTimes(1)
    })
})
