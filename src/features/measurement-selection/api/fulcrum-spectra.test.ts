import {beforeEach, expect, test, vi} from 'vitest'

import {apiMethods} from '@/shared/api/api-methods'

import {readFulcrumSpectra} from './fulcrum-spectra'

const request = vi.hoisted(() =>
    vi.fn<
        (
            command: {method: string; data: Record<string, unknown>},
            parse: (value: unknown) => unknown,
        ) => Promise<unknown>
    >(),
)
vi.mock('@/shared/api', async () => ({
    ...(await import('@/shared/api/api-ifaces')),
    ...(await import('@/shared/api/api-methods')),
    diezApi: {request},
}))

const date = '2026-12-28T00:00:00.123456Z'
const from = '2026-12-27T23:59:59.123456Z'
const till = '2026-12-28T00:00:01.123456Z'
const period = {source: 'archive', objectIdKnown: true, objectId: '5', ts: date, acsTypes: [1]}
const record = {
    source: 'archive',
    recordKind: 'vector',
    recordId: 1,
    pointNo: 4,
    sourcePointNo: 3,
    acsType: 1,
    acsMode: 1,
    direction: 1,
    devType: 7,
    units: 2,
    scale: 0,
    upperFreq: 1000,
    lowHigh: null,
    sourceComment: '',
    value: null,
}
const selection = {uid: 8, aggregateName: 'Насос', pointNo: 4, envelope: false}
const signal = new AbortController().signal

beforeEach(() => {
    request.mockReset()
})

test.each([false, true])(
    'отбирает спектры по опоре, виду и окну ±1 с, огибающая %s',
    async (envelope) => {
        request.mockImplementation(async ({method, data}, parse) => {
            const page = {...data, contractVersion: 1, hasMore: false}
            if (method === apiMethods.getAcousticPeriods) {
                return parse({
                    ...page,
                    periods: [
                        {...period, ts: till},
                        {...period, ts: from},
                    ],
                })
            }
            expect(method).toBe(apiMethods.getAcousticRecords)
            expect(data).toMatchObject({uid: 8, objectId: '5', objectIdKnown: true})
            const id = data.ts === from ? 11 : 1
            return parse({
                ...page,
                records: [
                    {...record, recordId: id},
                    {...record, recordId: id + 1, acsMode: 2},
                    {...record, recordId: id + 2, pointNo: 3, sourcePointNo: 4},
                    {...record, recordId: id + 3, acsMode: 5},
                    {...record, recordId: id + 4, acsType: 2},
                ],
            })
        })
        const result = await readFulcrumSpectra({...selection, date, envelope}, signal)
        expect(request.mock.calls[0]?.[0].data).toMatchObject({
            uid: 8,
            source: 'archive',
            from,
            till,
        })
        expect(result.map((entry) => entry.recordId)).toEqual(envelope ? [2, 12] : [1, 11])
        expect(result[0]).toMatchObject({uid: 8, aggregateName: 'Насос', period: {ts: till}})
    },
)

test.each([false, true])(
    'не запрашивает измерения другого и неизвестного объекта в тот же момент, огибающая %s',
    async (envelope) => {
        request.mockImplementation(async ({method, data}, parse) => {
            const page = {...data, contractVersion: 1, hasMore: false}
            if (method === apiMethods.getAcousticPeriods)
                return parse({
                    ...page,
                    periods: [
                        {...period, objectIdKnown: false, objectId: null},
                        period,
                        {...period, objectId: '6'},
                    ],
                })
            return parse({...page, records: [{...record, acsMode: envelope ? 2 : 1}]})
        })
        const entries = await readFulcrumSpectra(
            {...selection, date, objectId: '6', envelope},
            signal,
        )
        expect(request).toHaveBeenCalledTimes(2)
        expect(request.mock.calls[1]?.[0].data).toMatchObject({objectId: '6', ts: date})
        expect(entries.map((entry) => entry.period.objectId)).toEqual(['6'])
    },
)

test('если для объекта нет спектров за дату, не подставляет чужой объект', async () => {
    request.mockImplementation(async ({data}, parse) =>
        parse({...data, contractVersion: 1, hasMore: false, periods: [period], records: [record]}),
    )
    await expect(readFulcrumSpectra({...selection, date, objectId: '05'}, signal)).resolves.toEqual(
        [],
    )
    expect(request).toHaveBeenCalledTimes(1)
})

test('при пустом идентификаторе Legacy не ограничивает выборку по объекту', async () => {
    request.mockImplementation(async ({method, data}, parse) => {
        const page = {...data, contractVersion: 1, hasMore: false}
        if (method === apiMethods.getAcousticPeriods)
            return parse({
                ...page,
                periods: [period, {...period, objectIdKnown: false, objectId: null}],
            })
        return parse({...page, records: [{...record, recordId: data.objectIdKnown ? 1 : 2}]})
    })
    const entries = await readFulcrumSpectra({...selection, date, objectId: ''}, signal)
    expect(entries.map((entry) => entry.period.objectId)).toEqual(['5', null])
})

test('без даты выбирает последний момент своего объекта и повторно фильтрует окно ±1 с', async () => {
    request.mockImplementation(async ({method, data}, parse) => {
        const page = {...data, contractVersion: 1, hasMore: false}
        if (method === apiMethods.getAcousticPeriods)
            return parse({...page, periods: [{...period, objectId: '6', ts: till}, period]})
        return parse({...page, records: [record]})
    })
    const entries = await readFulcrumSpectra({...selection, objectId: '5'}, signal)
    expect(request.mock.calls[1]?.[0].data).toMatchObject({from, till})
    expect(request).toHaveBeenCalledTimes(3)
    expect(entries.map((entry) => entry.period.objectId)).toEqual(['5'])
})

test.each([
    ['2026-12-28T00:00:00Z', '000000'],
    ['2026-12-28T00:00:00.123Z', '123000'],
    ['2026-12-28T03:00:00.123456+03:00', '123456'],
])('при пустом результате за %s не выбирает другой замер', async (time, fraction) => {
    request.mockImplementation(async ({data}, parse) =>
        parse({...data, contractVersion: 1, hasMore: false, periods: []}),
    )
    await expect(readFulcrumSpectra({...selection, date: time}, signal)).resolves.toEqual([])
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0]?.[0].data).toMatchObject({
        from: `2026-12-27T23:59:59.${fraction}Z`,
        till: `2026-12-28T00:00:01.${fraction}Z`,
    })
})

test('без диагноза ищет последнюю дату спектров агрегата, до отбора опоры и режима', async () => {
    const scalar = {...period, acsTypes: [3], ts: '2026-12-29T11:00:00.000000Z'}
    request.mockImplementation(async ({method, data}, parse) => {
        const page = {...data, contractVersion: 1, hasMore: false}
        if (method === apiMethods.getAcousticPeriods) {
            if (data.from === from) {
                return parse({...page, periods: [period]})
            }
            if (data.offset === 0)
                return parse({...page, hasMore: true, periods: Array(100).fill(scalar)})
            return parse({
                ...page,
                periods: [period, {...period, ts: '2026-12-26T11:00:00.000000Z'}],
            })
        }
        expect(data.ts).toBe(date)
        return parse({...page, records: [{...record, pointNo: 1}]})
    })
    await expect(readFulcrumSpectra(selection, signal)).resolves.toEqual([])
    expect(request).toHaveBeenCalledTimes(4)
    expect(request.mock.calls[0]?.[0].data).toMatchObject({
        from: '0001-01-01T00:00:00Z',
        till: '9999-12-31T23:59:59.999999Z',
    })
    expect(request.mock.calls[1]?.[0].data.offset).toBe(100)
    expect(request.mock.calls[2]?.[0].data).toMatchObject({from, till})
})
