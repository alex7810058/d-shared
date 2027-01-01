import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi, parseApiResponse} from '@/shared/api'

import {diagnosisProblem} from './diagnosis-errors'
import {launchDiagnosis} from './diagnosis-launch-repository'

afterEach(() => vi.restoreAllMocks())

test.each([
    ['нарушен внешний формат ответа', {}],
    ['нет результата расчёта', {Success: true, Data: {}}],
    ['неизвестная ошибка', {Success: false, Message: 'Ошибка драйвера postgres: select *'}],
])('предлагает проверить историю диагнозов, если %s', async (_, response) => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getDiagnosisLaunchInfo)
            return parse({canRun: true, blockers: []})
        if (command.method === apiMethods.getDiagnosisProgress && typeof command.data === 'object')
            return parse({...command.data, found: false, status: 'NotFound'})
        return parse(parseApiResponse(response))
    })
    const result = launchDiagnosis(8, {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'})
    const message = await result.catch((error: unknown) => diagnosisProblem(error, 'Ошибка связи'))
    expect(message).toMatch(/историю диагнозов/i)
    expect(message).not.toMatch(/API|postgres|select/i)
})

test('скрывает техническую ошибку при проверке готовности до запуска', () => {
    expect(diagnosisProblem(Error('Ошибка драйвера postgres: select *'), 'Ошибка связи')).toBe(
        'Ошибка связи',
    )
})

test('сохраняет понятные причины отказа при передаче в уведомление', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({canRun: false, blockers: ['DIAES_DIAGNOSTIC_ROUTE_EMPTY']}),
    )
    const result = launchDiagnosis(8, {diagnosticRouteId: 7001, date: '2019-08-03T13:35:01Z'})
    const message = await result.catch((error: unknown) => diagnosisProblem(error, 'Ошибка связи'))
    expect(message).toBe('Диагностический маршрут пуст')
})
