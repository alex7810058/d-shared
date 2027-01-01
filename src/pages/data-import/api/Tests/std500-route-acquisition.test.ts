import {expect, test, vi} from 'vitest'

import type {diezApi} from '@/shared/api'

import {acquireStd500Route} from '../std500-route-acquisition'

const request = vi.hoisted(() => vi.fn<typeof diezApi.request>())
vi.mock('@/shared/api', async (original) => ({
    ...(await original<typeof import('@/shared/api')>()),
    diezApi: {request},
}))

test('запрашивает сохранение выбранного маршрута без ключа прибора', async () => {
    request.mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: true,
            deviceType: 'STD500',
            persistRequested: true,
            writePerformed: true,
            blockReasons: [],
            selection: {uid: 12, measureRouteId: 8},
            deviceReport: {
                selectedRoute: {uid: 12, measureRouteId: 8},
                points: [],
                persistencePerformed: true,
            },
        }),
    )
    await acquireStd500Route({uid: 12, measureRouteId: 8}, false)
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        method: 'std500ModelAcquireAndPersistRequest',
        data: {uid: 12, measureRouteId: 8, persist: true, includeSignal: false},
    })
})

test('показывает причину отказа сервера без полей успешного ответа', async () => {
    request.mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: false,
            deviceType: 'STD500',
            persistRequested: false,
            writePerformed: false,
            blockReasons: ['STD500 routed ownership semantic SHA mismatch'],
            selection: {uid: 12, measureRouteId: 8},
            deviceReport: {mode: 'frontend-routed-acquisition-v1'},
        }),
    )
    await expect(acquireStd500Route({uid: 12, measureRouteId: 8}, true)).rejects.toThrow(
        'STD500 routed ownership semantic SHA mismatch',
    )
})

test('при отсутствии новой записи сохраняет неопределённый статус', async () => {
    request.mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: true,
            deviceType: 'STD500',
            persistRequested: true,
            writePerformed: false,
            blockReasons: [],
            selection: {uid: 12, measureRouteId: 8},
            deviceReport: {
                selectedRoute: {uid: 12, measureRouteId: 8},
                persistencePerformed: false,
            },
        }),
    )
    const report = await acquireStd500Route({uid: 12, measureRouteId: 8}, true)
    expect(report.deviceReport?.persistencePerformed).toBe(false)
})
