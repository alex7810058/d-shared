import {beforeEach, describe, expect, test, vi} from 'vitest'

import {apiIfaces} from '@/shared/api/api-ifaces'

import {makePeriod, makeRecord, testTimestamp} from '../Tests/fixtures'
import {
    getAcousticPeriods,
    getAcousticRecords,
    readAllAcousticPeriods,
    readAllAcousticRecords,
    readCanonicalAcoustics,
} from './acoustic-catalog-repository'

const request = vi.hoisted(() =>
    vi.fn<
        (
            command: {iface: string; method: string; data: Record<string, unknown>},
            parse: (data: unknown) => unknown,
            options?: unknown,
        ) => Promise<unknown>
    >(),
)

vi.mock('@/shared/api/diez/diez-api', () => ({diezApi: {request}}))

beforeEach(() => {
    request.mockReset()
})

describe('canonical acoustics repository', () => {
    test('getAcousticPeriods отправляет только uid, от и до, limit и offset', async () => {
        request.mockImplementationOnce(async (_, parse) =>
            parse({periods: [makePeriod()], hasMore: false}),
        )

        const page = await getAcousticPeriods({
            uid: 1407,
            from: '0001-01-01T00:00:00Z',
            till: '9999-12-31T23:59:59.999999Z',
        })

        expect(page.items).toHaveLength(1)
        expect(request.mock.calls[0]?.[0]).toEqual({
            iface: apiIfaces.diaes,
            method: 'getAcousticPeriods',
            data: {
                uid: 1407,
                from: '0001-01-01T00:00:00Z',
                till: '9999-12-31T23:59:59.999999Z',
                limit: 100,
                offset: 0,
            },
        })
    })

    test('getAcousticRecords не добавляет unitId и acsType', async () => {
        const period = makePeriod({
            source: 'savedMeasurements',
            unitId: 'DV8',
            acsTypes: [2],
        })
        request.mockImplementationOnce(async (_, parse) =>
            parse({records: [makeRecord({source: 'savedMeasurements'})], hasMore: false}),
        )

        await getAcousticRecords({uid: 1407, period})

        const command = request.mock.calls[0]?.[0]
        expect(command?.data).toEqual({
            uid: 1407,
            source: 'savedMeasurements',
            ts: testTimestamp,
            objectIdKnown: false,
            objectId: null,
            limit: 100,
            offset: 0,
        })
        expect(command?.data).not.toHaveProperty('unitId')
        expect(command?.data).not.toHaveProperty('acsType')
    })

    test('readAllAcousticPeriods читает все страницы через hasMore', async () => {
        const offsets: unknown[] = []
        request.mockImplementation(async (command, parse) => {
            offsets.push(command.data.offset)
            if (command.data.offset === 0) {
                return parse({
                    periods: [
                        makePeriod({ts: '2026-12-10T12:58:07.000000Z'}),
                        makePeriod({ts: '2026-12-10T12:59:07.000000Z'}),
                    ],
                    hasMore: true,
                })
            }
            return parse({
                periods: [makePeriod({ts: '2026-12-10T13:00:07.000000Z'})],
                hasMore: false,
            })
        })

        const periods = await readAllAcousticPeriods({
            uid: 1407,
            from: 'from',
            till: 'till',
            limit: 2,
        })

        expect(periods).toHaveLength(3)
        expect(offsets).toEqual([0, 2])
    })

    test('readAllAcousticRecords также читает все страницы', async () => {
        const offsets: unknown[] = []
        request.mockImplementation(async (command, parse) => {
            offsets.push(command.data.offset)
            return parse({
                records:
                    command.data.offset === 0
                        ? [makeRecord({recordId: 1}), makeRecord({recordId: 2})]
                        : [makeRecord({recordId: 3})],
                hasMore: command.data.offset === 0,
            })
        })

        const records = await readAllAcousticRecords({
            uid: 1407,
            period: makePeriod(),
            limit: 2,
        })

        expect(records.map(({recordId}) => recordId)).toEqual([1, 2, 3])
        expect(offsets).toEqual([0, 2])
    })

    test('readCanonicalAcoustics сохраняет partial errors и пропускает measurementSamples', async () => {
        const first = makePeriod()
        const second = makePeriod({ts: '2026-12-10T12:59:07.000000Z'})
        const samples = makePeriod({
            source: 'measurementSamples',
            ts: '2026-12-10T13:00:07.000000Z',
        })
        const recordRequests: string[] = []
        request.mockImplementation(async (command, parse) => {
            if (command.method === 'getAcousticPeriods') {
                return parse({periods: [first, second, samples], hasMore: false})
            }
            const ts = String(command.data.ts)
            recordRequests.push(ts)
            if (ts === first.ts) throw new Error('server message')
            return parse({records: [makeRecord()], hasMore: false})
        })

        const result = await readCanonicalAcoustics({
            uid: 1407,
            name: 'DV8',
            from: 'from',
            till: 'till',
        })

        expect(result.entries).toHaveLength(1)
        expect(result.errors).toHaveLength(1)
        expect(result.errors[0]?.message).toBe('server message')
        expect(recordRequests).toEqual([first.ts, second.ts])
        expect(recordRequests).not.toContain(samples.ts)
    })

    test('некорректный uid отклоняется до сетевого запроса', async () => {
        await expect(
            getAcousticPeriods({uid: 0, from: 'from', till: 'till'}),
        ).rejects.toThrow('uid')
        expect(request).not.toHaveBeenCalled()
    })
})
