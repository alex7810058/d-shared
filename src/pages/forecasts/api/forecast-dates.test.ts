import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {getForecastParameters, prognoseForValue, prognoseFailureDate} from './forecast-dates'

afterEach(() => {
    vi.restoreAllMocks()
})
const point = {
    rowKind: 'Physical' as const,
    name: 'Г.Виброскорость',
    pointNo: 1,
    targetNo: 0,
    procScheme: 2,
    blockName: 'Электродвигатель',
    value: 6.25,
    hiLimit: 4.5,
    unit: 'мм/с',
}
const run = {
    id: 71,
    uid: 8,
    diagnosticRouteId: 9,
    active: true,
    legacyDParams: [
        point,
        {...point, value: -1},
        {...point, procScheme: 7},
        {...point, procScheme: 8},
    ],
}

test('порог задаётся строго по выбранным записи, опоре и параметру', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_, read) => read([run]))
    expect(await getForecastParameters(8, 9, 71)).toEqual([point])
    expect(request.mock.calls[0]?.[0].data).toMatchObject({
        uid: 8,
        runId: 71,
        activeOnly: true,
        diagnosticRouteId: 9,
        includeForecastParameters: true,
    })
    request.mockImplementationOnce(async (_, read) =>
        read({status: 'Predicted', date: '2027-01-26T09:17:48.3686336+03:00', comment: ''}),
    )
    const result = await prognoseForValue(8, 9, 71, point, 6.39)
    expect(request.mock.calls[1]?.[0]).toMatchObject({
        method: apiMethods.prognoseForValue,
        data: {
            uid: 8,
            diagnosticRouteId: 9,
            runId: 71,
            pointNo: 1,
            targetNo: 0,
            name: point.name,
            targetValue: 6.39,
        },
    })
    expect(result.status).toBe('Predicted')
})
test.each([{uid: 1}, {id: 72}, {active: false}, {diagnosticRouteId: 10}, {isForecast: true}])(
    'исключает данные другой записи и неактивную историю %o',
    async (patch) => {
        vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) =>
            read([{...run, ...patch}]),
        )
        await expect(getForecastParameters(8, 9, 71)).rejects.toThrow(Error)
    },
)
test('дату отказа запрашивает заново, отсутствие данных не подменяет исправностью', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) =>
        read({
            status: 'NoData',
            diagnosisCount: 11,
            historyFrom: '2026-11-22',
            comment: 'Нет данных',
            candidates: [],
        }),
    )
    expect(await prognoseFailureDate(8, 9)).toMatchObject({status: 'NoData', candidates: []})
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        method: apiMethods.prognoseFailureDate,
        data: {uid: 8, diagnosticRouteId: 9},
    })
})
