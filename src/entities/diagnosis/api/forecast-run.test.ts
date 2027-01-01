import {afterEach, expect, test, vi} from 'vitest'
import {ZodError} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {diagnosisRepository} from './diagnosis-repository'

const date = '2026-12-27T21:00:00.000000Z'
const run = {id: 20, diagnosticRouteId: 7, isForecast: true, active: true, date}
const state = {
    diagnosisStateId: 5,
    diagnosisStateName: 'Дисбаланс',
    probability: 54,
    strength: 2,
    strengthState: 'Medium',
    associations: [
        {
            locators: [
                {
                    diagnosisParameterName: 'Виброскорость',
                    isDefined: true,
                    runtimeValue: 4.5,
                    runtimeStatus: 'Calculated',
                },
            ],
        },
    ],
}
const payload = {
    dateForecast: {status: 'Predicted'},
    legacyStates: [
        state,
        {
            ...state,
            diagnosisStateId: 6,
            strength: 0,
            probability: 0,
            strengthState: 'None',
            associations: [{locators: [{isDefined: false}]}],
        },
    ],
    legacyDiagnosisArchiveStates: [5, 6].map((diagnosisStateId) => ({
        diagnosisStateId,
        diagnosisStateBlockName: 'Ротор',
    })),
}
const forecast = {
    ...run,
    date: '2026-12-27T21:00:00.000Z',
    uid: 8,
    technical: {resultPayload: payload},
}
afterEach(() => vi.restoreAllMocks())

test('последним диагнозом не становится прогноз даже при повторном запросе', async () => {
    vi.spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_, read) => read([{...forecast, ts: date, ...payload}]))
        .mockImplementationOnce(async (_, read) => read([forecast]))
    await expect(diagnosisRepository.getLatest(8)).rejects.toThrow(
        'Вместо последнего диагноза получен прогноз',
    )
})

test('пропускает прогноз при поиске исходного диагноза для повторного расчёта', async () => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) => read([forecast]))
    expect(await diagnosisRepository.getHistory(8, date, 7)).toEqual([])
})

test('запрашивает точный прогноз с ДП и ДС и оставляет пропущенные оценки пустыми', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_, read) => read([forecast]))
    const result = await diagnosisRepository.getById(8, run)
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        iface: apiIfaces.diaes,
        method: apiMethods.getDiagnosisHistory,
        data: {
            uid: 8,
            runId: run.id,
            diagnosticRouteId: 7,
            includeTechnical: true,
            includeDParams: true,
        },
    })
    expect(result).toMatchObject({
        runId: 20,
        blocks: [
            {
                name: 'Ротор',
                defects: [
                    {strength: 2, probability: 54, parameters: [{value: 4.5}]},
                    {strength: null, probability: null, status: 'no-data'},
                ],
            },
        ],
    })
})

test.each([
    {uid: 7},
    {id: 21},
    {diagnosticRouteId: 9},
    {isForecast: undefined},
    {date: '2026-12-29T21:00:00Z'},
])('не открывает подменённый прогноз %o', async (patch) => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) =>
        read([{...forecast, ...patch}]),
    )
    await expect(diagnosisRepository.getById(8, run)).rejects.toThrow(ZodError)
})

test('не показывает сохранённый прогноз вместо обычного диагноза', async () => {
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) =>
        read([{uid: 8, id: 20, ts: date, result_payload: payload}]),
    )
    await expect(diagnosisRepository.getById(8, {...run, isForecast: false})).rejects.toThrow(
        'Вместо диагноза получен прогноз',
    )
})
