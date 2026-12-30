import {expect, test, vi} from 'vitest'

import {apiIfaces} from '@/shared/api/api-ifaces'
import {apiMethods} from '@/shared/api/api-methods'

import type {AcousticPeriod} from '../model/spectra'
import {getAcousticPeriods, getAcousticRecords} from './spectra-repository'

const request = vi.hoisted(() =>
    vi.fn<(command: unknown, parse: (data: unknown) => unknown) => Promise<unknown>>(),
)
vi.mock('@/shared/api', async () => ({
    ...(await import('@/shared/api/api-ifaces')),
    ...(await import('@/shared/api/api-methods')),
    diezApi: {request},
}))

const ts = '2026-11-12T10:00:00.123456Z'
const range = {from: '2026-01-01T00:00:00Z', till: '2026-12-31T00:00:00Z'}
const period = {source: 'archive', ts, objectIdKnown: true, objectId: '2'}
const page = {uid: 8, offset: 0, limit: 100, hasMore: false, contractVersion: 1}

test.each([25, 0, null, undefined])(
    'сохраняет частоту вращения MEAS27: %s',
    async (rotationFrequencyHz) => {
        const savedPeriod = {
            source: 'savedMeasurements',
            unitId: 'DV8',
            ts,
            objectIdKnown: false,
            objectId: null,
            acsTypes: [1],
        } satisfies AcousticPeriod
        request.mockImplementationOnce(async (_, parse) =>
            parse({
                ...page,
                uid: null,
                unitId: 'DV8',
                source: 'savedMeasurements',
                ts,
                objectIdKnown: false,
                objectId: null,
                databaseWritePerformed: false,
                records: [
                    {
                        source: 'savedMeasurements',
                        unitId: 'DV8',
                        recordKind: 'vector',
                        recordId: 42,
                        pointNo: 1,
                        sourcePointNo: 1,
                        direction: 1,
                        devType: 21,
                        acsType: 1,
                        acsMode: 1,
                        units: 1,
                        scale: 0,
                        upperFreq: 1000,
                        lowHigh: 0,
                        sourceComment: '',
                        value: null,
                        sampleCount: 3200,
                        payloadSha256: 'A'.repeat(64),
                        filterFreq: null,
                        rotationFrequencyHz,
                    },
                ],
            }),
        )
        const result = await getAcousticRecords(8, savedPeriod, 0)
        const record = result.items[0]
        expect(record?.source).toBe('savedMeasurements')
        expect(
            record && 'rotationFrequencyHz' in record ? record.rotationFrequencyHz : undefined,
        ).toBe(rotationFrequencyHz)
    },
)

test('сохраняет разные объекты с одинаковым временем', async () => {
    request.mockImplementationOnce(async (_, parse) =>
        parse({...range, ...page, periods: [period, {...period, objectId: '1'}]}),
    )
    const result = await getAcousticPeriods(8, range.from, range.till, 0)
    expect(result.items.map((row) => row.objectId)).toEqual(['2', '1'])
    expect(request).toHaveBeenLastCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticPeriods,
            data: {
                uid: 8,
                ...range,
                source: 'archive',
                limit: 100,
                offset: 0,
            },
        },
        expect.any(Function),
    )
})

test('запрашивает только метаданные по точному архивному ключу и отклоняет ответ другого объекта', async () => {
    const record = {
        source: 'archive',
        recordKind: 'scalar',
        recordId: 1,
        pointNo: 2,
        sourcePointNo: 1,
        acsType: 3,
        acsMode: 22,
        units: 11,
        scale: 0,
        direction: 0,
        devType: 7,
        upperFreq: 0,
        lowHigh: null,
        sourceComment: 'Проверка',
        value: 0,
    }
    request.mockImplementationOnce(async (_, parse) =>
        parse({...page, ...period, records: [record]}),
    )
    request.mockImplementationOnce(async (_, parse) =>
        parse({...page, ...period, objectId: '3', records: []}),
    )
    const selector = {...period, source: 'archive' as const}
    await expect(getAcousticRecords(8, selector, 0)).resolves.toMatchObject({items: [record]})
    expect(request).toHaveBeenLastCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticRecords,
            data: {
                uid: 8,
                ...period,
                limit: 100,
                offset: 0,
            },
        },
        expect.any(Function),
    )
    await expect(getAcousticRecords(8, selector, 0)).rejects.toThrow(/objectId/)
})

test('сохраняет контекст агрегата из ответа и принимает ответ прежнего API', async () => {
    const record = {
        source: 'archive',
        recordKind: 'vector',
        recordId: 1,
        pointNo: 2,
        sourcePointNo: 2,
        acsType: 1,
        acsMode: 1,
        units: 2,
        scale: 0,
        direction: 1,
        devType: 7,
        upperFreq: 1000,
        lowHigh: 0,
        sourceComment: '',
        value: null,
    }
    const aggregateContext = {
        status: 'resolved',
        uid: 8,
        unitId: 'DV8',
        name: 'Насос',
        placementId: 3,
        placementName: 'Цех',
    }
    request.mockImplementationOnce(async (_, parse) =>
        parse({...page, ...period, records: [{...record, aggregateContext}, record]}),
    )
    const result = await getAcousticRecords(8, {...period, source: 'archive'}, 0)
    expect(result.items[0]).toMatchObject({aggregateContext})
    expect(result.items[1]).not.toHaveProperty('aggregateContext')
})

test('сохраняет неразрешённый контекст MEAS27 вместе с исходным идентификатором', async () => {
    const savedPeriod = {
        source: 'savedMeasurements',
        unitId: 'DV8',
        ts,
        objectIdKnown: false,
        objectId: null,
        acsTypes: [1],
    } as const
    const aggregateContext = {
        status: 'unresolved',
        uid: null,
        unitId: null,
        name: null,
        placementId: null,
        placementName: null,
    }
    request.mockImplementationOnce(async (_, parse) =>
        parse({
            ...page,
            uid: null,
            unitId: 'DV8',
            source: 'savedMeasurements',
            ts,
            objectIdKnown: false,
            objectId: null,
            databaseWritePerformed: false,
            records: [
                {
                    source: 'savedMeasurements',
                    unitId: 'DV8',
                    recordKind: 'vector',
                    recordId: 42,
                    pointNo: 1,
                    sourcePointNo: 1,
                    direction: 1,
                    devType: 21,
                    acsType: 1,
                    acsMode: 1,
                    units: 1,
                    scale: 0,
                    upperFreq: 1000,
                    lowHigh: 0,
                    sourceComment: '',
                    value: null,
                    sampleCount: 3200,
                    payloadSha256: 'A'.repeat(64),
                    filterFreq: null,
                    aggregateContext,
                },
            ],
        }),
    )
    const result = await getAcousticRecords(8, {...savedPeriod, acsTypes: [1]}, 0)
    expect(result.items[0]).toMatchObject({unitId: 'DV8', aggregateContext})
})
