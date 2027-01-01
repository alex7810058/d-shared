import {afterEach, expect, test, vi} from 'vitest'
import {ZodError} from 'zod'

import {diezApi} from '@/shared/api'

import {cancelForecast, getForecastProgress} from './forecast-progress'

const key = {
    uid: 8,
    diagnosticRouteId: 7001,
    date: '2026-12-28T00:00:00+03:00',
    progressId: '0023c02a-6912-47a8-af8a-dab5dc20657f',
}
afterEach(() => vi.restoreAllMocks())

test('принимает дату с тем же временем UTC и отличает 0% от отсутствия процента', async () => {
    const request = vi.spyOn(diezApi, 'request')
    for (const percent of [null, 0, 100]) {
        request.mockImplementationOnce(async (_, read) =>
            read({
                ...key,
                date: '2026-12-27T21:00:00.000000Z',
                found: true,
                status: 'Running',
                percent,
            }),
        )
        expect((await getForecastProgress(key, () => true)).percent).toBe(percent)
    }
})

test.each([
    {uid: 9},
    {diagnosticRouteId: 7002},
    {date: '2026-12-27T21:00:00.000001Z'},
    {progressId: 'другой запуск'},
])('отвергает прогресс и остановку другого запроса %o', async (patch) => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, read) =>
        read({...key, ...patch, status: 'Cancelled', found: true}),
    )
    await expect(getForecastProgress(key, () => true)).rejects.toThrow(ZodError)
    await expect(cancelForecast(key, () => true)).rejects.toThrow(ZodError)
})
