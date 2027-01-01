import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {trendParameterOptions} from '../utils/trends'
import {forecastTrends} from './trend-forecast'

const date = '2026-12-01T10:00:00.000Z'
const row = {
    key: 'a',
    label: 'ДП',
    points: [{runId: 1, index: 0, time: Date.parse(date), value: 4}],
}
afterEach(() => {
    vi.restoreAllMocks()
})

test('передаёт только исходные точки и разделяет длинный список по рядам', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        expect(args.method).toBe(apiMethods.prognoseForTrend)
        const {series} = args.data as {series: unknown[]}
        expect(series.length).toBeLessThanOrEqual(64)
        return parse({
            series: series.map(() => ({
                model: 'степенная',
                points: [
                    {date, value: 4},
                    {date: '2026-12-01T22:00:00Z', value: 5},
                ],
            })),
        })
    })
    const rows = Array.from({length: 65}, (_, i) => ({...row, key: String(i)}))
    const result = await forecastTrends(7, [
        ...rows,
        {...row, smoothed: true},
        {...row, forecast: true},
    ])
    expect(result.size).toBe(65)
    expect(request).toHaveBeenCalledTimes(2)
    expect(result.get('64')?.points.at(-1)?.value).toBe(5)
    expect(result.get('64')?.model).toBe('степенная')
})
test('учитывает лимит ответа Hub при длинном прогнозе до даты отказа', async () => {
    const sizes: number[] = []
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        const {series} = args.data as {series: unknown[]}
        sizes.push(series.length)
        return parse({series: series.map(() => ({points: []}))})
    })
    const time = Date.parse(date)
    const day = 86_400_000
    const points = [1, 2, 3].map((value) => ({
        runId: value,
        index: value - 1,
        time: time + (value - 3) * day,
        value,
    }))
    const failureDate = new Date(time + 100 * day).toISOString()
    await forecastTrends(
        7,
        Array.from({length: 50}, (_, i) => ({...row, key: String(i), points, failureDate})),
    )
    expect(sizes).toEqual([49, 1])
})
test('не присоединяет чужой прогноз и не выдаёт укороченный ряд за полный', async () => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, parse) => parse({series: []}))
    await expect(forecastTrends(7, [row])).rejects.toThrow('не для всех')
    await expect(
        forecastTrends(7, [{...row, points: Array(10001).fill(row.points[0])}]),
    ).rejects.toThrow('10 000')
})
test('дата отказа берётся из последней точки в местном времени OLE', () => {
    const run = (id: number, failTimeOleDate: number) => ({
        id,
        date: new Date(2026, 1, id).toISOString(),
        legacyDParams: [
            {
                rowKind: 'Physical',
                name: 'A',
                pointNo: 1,
                targetNo: 0,
                procScheme: 4,
                value: 3,
                blockName: null,
                failTimeOleDate,
            },
        ],
    })
    const first = run(1, 46023.5)
    expect(trendParameterOptions([first], 'Параметры A')[0]?.failureDate).toBe(
        new Date(2026, 0, 1, 12).toISOString(),
    )
    expect(trendParameterOptions([run(2, 0), first], 'Параметры A')[0]?.failureDate).toBeUndefined()
})

test('передаёт точное время исходной точки и учитывает горизонт только без будущего отказа', async () => {
    const precise = '2026-12-01T10:00:00.000321Z'
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse({series: [{points: []}, {points: []}]}))
    const source = {...row, points: [{...row.points[0]!, micros: 321}]}
    const failureDate = '2026-12-02T10:00:00.000Z'
    await forecastTrends(7, [source, {...source, key: 'b', failureDate}], 3)
    expect(request.mock.calls[0]?.[0].data).toMatchObject({
        series: [
            {points: [{date: precise}], failureDate: '2026-12-04T10:00:00.000321Z'},
            {failureDate},
        ],
    })
})

test.each([0, -1])(
    'при интервале %i продолжает только ряд с будущей датой отказа',
    async (days) => {
        const request = vi
            .spyOn(diezApi, 'request')
            .mockImplementation(async (_, parse) => parse({series: [{points: []}]}))
        const failureDate = '2026-12-20T10:00:00Z'
        await forecastTrends(
            7,
            [row, {...row, key: 'c', failureDate: date}, {...row, key: 'b', failureDate}],
            days,
        )
        expect(request.mock.calls[0]?.[0].data).toMatchObject({series: [{failureDate}]})
    },
)
test('различает ответ Hub и исходный ряд в одной миллисекунде', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            series: [
                {
                    points: [
                        {date, value: 4},
                        {date: '2026-12-01T22:00:00Z', value: 5},
                    ],
                },
            ],
        }),
    )
    await expect(
        forecastTrends(7, [{...row, points: [{...row.points[0]!, micros: 1}]}]),
    ).rejects.toThrow('Даты прогноза')
})

test('не отправляет следующие пакеты после смены выбора', async () => {
    const controller = new AbortController()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) => {
        controller.abort()
        return parse({series: [{points: []}]})
    })
    const rows = Array.from({length: 20}, (_, i) => ({...row, key: String(i)}))
    await expect(forecastTrends(7, rows, 4999, controller.signal)).rejects.toMatchObject({
        name: 'AbortError',
    })
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0]?.[2]?.isCurrent?.()).toBe(false)
})
