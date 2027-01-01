import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {prognoseForDate} from './prognosis'
const date = '2026-12-28T00:00:00+03:00'
const response = {
    uid: 8,
    diagnosticRouteId: 9,
    runId: 321,
    databaseWritePerformed: true,
    isSupported: true,
    status: 'Predicted',
    forecastDate: date,
    result: {
        dateForecast: {
            status: 'Predicted',
            diagnosisCount: '3',
            historyFrom: '2026-11-28',
            forecastParameterCount: 2,
        },
        legacyStates: [],
        legacyDiagnosisArchiveStates: [
            {
                diagnosisStateName: 'Износ подшипника',
                diagnosisStateBlockName: 'Насос',
                probabilityPercent: 82,
                strength: 1.75,
            },
        ],
    },
}
afterEach(() => {
    vi.restoreAllMocks()
})

test('прогнозный диагноз сохраняет число записей и рассчитанную силу дефекта без сводки маршрута', async () => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) => read(response))
    const result = await prognoseForDate(8, 9, date)
    expect(result).toMatchObject({
        status: 'Predicted',
        runId: 321,
        databaseWritePerformed: true,
        result: {
            dateForecast: {
                diagnosisCount: 3,
                forecastParameterCount: 2,
                historyFrom: '2026-11-28',
                blocks: [{defects: [{name: 'Износ подшипника', probability: 82, strength: 1.75}]}],
            },
        },
    })
})
test.each([
    {uid: 1},
    {diagnosticRouteId: 5},
    {databaseWritePerformed: false},
    {databaseWritePerformed: undefined},
    {runId: 0},
    {runId: undefined},
    {forecastDate: '2026-12-29T00:00:00+03:00'},
    {
        result: {
            ...response.result,
            dateForecast: {...response.result.dateForecast, status: 'NoData'},
        },
    },
])('не показывает неподходящий ответ %o', async (patch) => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) =>
        read({...response, ...patch}),
    )
    await expect(prognoseForDate(8, 9, date)).rejects.toThrow(Error)
})

test.each([
    {forecastDate: '2026-12-29T00:00:00+03:00', result: {prognosis: {state: 0}}},
    {forecastDate: date, result: undefined},
    {forecastDate: date, result: {}},
])('отклоняет чужую дату и пустую сводку старого сервера %o', async (patch) => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) =>
        read({status: 'Predicted', isSupported: true, ...patch}),
    )
    await expect(prognoseForDate(8, 9, date)).rejects.toThrow(Error)
})
