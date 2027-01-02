import {beforeEach, expect, test, vi} from 'vitest'

import {apiIfaces} from '@/shared/api/api-ifaces'

import {makeAcousticSeriesResponse, testSha256} from '../Tests/fixtures'
import {getAcousticSeries} from './acoustic-series-repository'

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
    request.mockImplementation(async (_, parse) => parse(makeAcousticSeriesResponse()))
})

const records = [
    {
        source: 'archive',
        recordKind: 'vector',
        recordId: 995,
        expectedPayloadSha256: testSha256,
    },
]

test('uid имеет приоритет над unitId в canonical getAcousticSeries', async () => {
    await getAcousticSeries({uid: 1407, unitId: 'DV8', records})

    const command = request.mock.calls[0]?.[0]
    expect(command).toMatchObject({
        iface: apiIfaces.diaes,
        method: 'getAcousticSeries',
        data: {uid: 1407, view: 'full', records},
    })
    expect(command?.data).not.toHaveProperty('unitId')
})

test('unitId-only путь сохраняется для аналитического чтения', async () => {
    await getAcousticSeries({unitId: 'DV8', records})

    const command = request.mock.calls[0]?.[0]
    expect(command?.data).toMatchObject({unitId: 'DV8', view: 'full', records})
    expect(command?.data).not.toHaveProperty('uid')
})

test('отсутствие uid и unitId отклоняется до запроса', async () => {
    await expect(getAcousticSeries({records})).rejects.toThrow('uid или unitId')
    expect(request).not.toHaveBeenCalled()
})
