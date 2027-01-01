import {expect, test, vi} from 'vitest'

import {apiIfaces} from '@/shared/api/api-ifaces'
import {apiMethods} from '@/shared/api/api-methods'

import {getMeasurementDates} from './measurement-dates-repository'

const request = vi.hoisted(() =>
    vi.fn<(args: unknown, parse: (data: unknown) => unknown) => unknown>(),
)
vi.mock('@/shared/api', async () => ({
    ...(await import('@/shared/api/api-ifaces')),
    ...(await import('@/shared/api/api-methods')),
    diezApi: {request},
}))

test('один запрос на страницу сохраняет точное время и курсор', async () => {
    const before = '2026-11-12T10:00:00.123457Z'
    const date = '2026-11-12T10:00:00.123456Z'
    const older = '2026-11-12T10:00:00.123455Z'
    request.mockImplementationOnce(async (_, parse) =>
        parse({
            uid: 8,
            diagnosticRouteId: 7001,
            latestCandidateDate: date,
            dates: [{date}, {date: older}],
            hasMore: true,
        }),
    )

    await expect(getMeasurementDates(8, 7001, 2, before)).resolves.toEqual({
        latestCandidateDate: date,
        dates: [date, older],
        nextBefore: older,
    })
    expect(request).toHaveBeenCalledExactlyOnceWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getDiagnosisAvailableDates,
            data: {uid: 8, diagnosticRouteId: 7001, limit: 2, before},
        },
        expect.any(Function),
    )
})

test('отклоняет страницу с повторным курсором', async () => {
    const before = '2026-11-12T10:00:00.123457Z'
    const date = '2026-11-12T10:00:00.123456Z'
    request.mockImplementationOnce(async (_, parse) =>
        parse({
            uid: 8,
            diagnosticRouteId: 7001,
            latestCandidateDate: date,
            dates: [{date}, {date: before}],
            hasMore: true,
        }),
    )

    await expect(getMeasurementDates(8, 7001, 2, before)).rejects.toThrow(
        'Некорректная страница дат измерений',
    )
})
