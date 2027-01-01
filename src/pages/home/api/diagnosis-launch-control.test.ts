import {beforeEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods} from '@/shared/api'

import {cancelDiagnosis, getDiagnosisLaunchResult} from './diagnosis-launch-control'

const request = vi.hoisted(() =>
    vi.fn<(command: unknown, parse: (data: unknown) => unknown) => Promise<unknown>>(),
)
vi.mock('@/shared/api', async () => ({
    ...(await import('@/shared/api/api-ifaces')),
    ...(await import('@/shared/api/api-methods')),
    diezApi: {request},
}))

const key = {
    uid: 8,
    diagnosticRouteId: 7001,
    date: '2019-08-03T13:35:01.123456Z',
    progressId: '32c768f2-caf4-4d7e-b1d7-78327fbe059e',
}
const result = {...key, found: true, runId: 12, historyId: 55, state: 1}
function reply(value: unknown) {
    request.mockImplementationOnce(async (_, parse: (data: unknown) => unknown) => parse(value))
}

beforeEach(() => {
    request.mockReset()
})

test('выбирает сохранённый запуск по runId и не подменяет его идентификатором истории', async () => {
    reply(result)
    await expect(getDiagnosisLaunchResult(key)).resolves.toEqual({id: 12, date: key.date})
    expect(request.mock.calls[0]?.[0]).toEqual({
        iface: apiIfaces.diaes,
        method: apiMethods.getDiagnosisLaunchResult,
        data: key,
    })
    reply({found: false})
    await expect(getDiagnosisLaunchResult(key)).resolves.toBeNull()
})

test('отличает сохранённый диагноз со сбоем подбора работ от неудачного расчёта', async () => {
    reply({...result, repairJobsUnavailable: true})
    await expect(getDiagnosisLaunchResult(key)).resolves.toEqual({
        id: 12,
        date: key.date,
        repairJobsUnavailable: true,
    })
})

test.each([
    {uid: 9},
    {diagnosticRouteId: 7002},
    {date: '2019-08-03T13:35:01.123457Z'},
    {progressId: '32c768f2-caf4-4d7e-b1d7-78327fbe059f'},
    {runId: 0},
    {runId: '12'},
    {found: 'true'},
])('отклоняет чужой или повреждённый результат %o', async (override) => {
    reply({...result, ...override})
    await expect(getDiagnosisLaunchResult(key)).rejects.toThrow(/подтверждение записи диагноза/)
})

test.each(['Cancelled', 'AlreadyCompleted', 'WriteStarted', 'NotFound'])(
    'отмена по ключу запуска различает %s',
    async (status) => {
        reply({...key, status})
        await expect(cancelDiagnosis(key)).resolves.toBe(status)
        expect(request.mock.calls[0]?.[0]).toEqual({
            iface: apiIfaces.diaes,
            method: apiMethods.cancelDiagnosis,
            data: key,
        })
    },
)

test('не принимает отмену другого запуска и неизвестный статус', async () => {
    reply({...key, progressId: 'other', status: 'Cancelled'})
    await expect(cancelDiagnosis(key)).rejects.toThrow(/ответ на отмену/)
    reply({...key, status: 'Unknown'})
    await expect(cancelDiagnosis(key)).rejects.toThrow(/ответ на отмену/)
})
