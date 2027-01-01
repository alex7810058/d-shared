import {beforeEach, expect, test, vi} from 'vitest'

import type {diezApi} from '@/shared/api'

import {std500ModelExchange} from '../std500-model-exchange'

const request = vi.hoisted(() => vi.fn<typeof diezApi.request>())
vi.mock('@/shared/api', async (original) => ({
    ...(await original<typeof import('@/shared/api')>()),
    diezApi: {request},
}))
const sha = 'B'.repeat(64)
const selection = {uid: 1403, measureRouteId: 7089}
const preparedResponse = () => ({
    isSuccess: true,
    deviceType: 'STD500',
    blockReasons: [],
    deviceReport: {readOnly: true, deviceWriteCommandsSent: false},
    selection: {...selection, routeName: 'Test321'},
    routeTaskPreview: {selectedRouteCount: 1, physicalPointCount: 40},
    preparedArm: {semanticSha256: sha, opaqueArmToken: 'opaque', operation: 'upload'},
})
beforeEach(() => {
    request.mockReset()
})
test('готовит один маршрут по модели и передаёт полученный токен', async () => {
    request.mockImplementation(async (_command, parse) => parse(preparedResponse()))
    const prepared = await std500ModelExchange.prepare(selection)
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        method: 'std500ModelRouteUploadPrepareRequest',
        data: selection,
    })
    request.mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: true,
            deviceType: 'STD500',
            blockReasons: [],
            deviceReport: {
                status: 'Committed',
                deviceCommitted: true,
                databaseBindingUpdated: true,
            },
        }),
    )
    expect(await std500ModelExchange.execute(prepared)).toMatchObject({
        state: 'ready',
        writeLocked: false,
    })
    expect(request.mock.calls[1]?.[0]).toMatchObject({
        method: 'std500ModelRouteUploadExecuteRequest',
        data: {
            armToken: 'opaque',
            expectedArmSha256: sha,
            confirmation: 'WRITE_PREPARED_STD500_PRODUCTION_ROUTE',
        },
    })
})
test('не принимает подготовку другого маршрута', async () => {
    request.mockImplementation(async (_command, parse) =>
        parse({...preparedResponse(), selection: {...selection, uid: 10}}),
    )
    await expect(std500ModelExchange.prepare(selection)).rejects.toThrow(
        'Не удалось подготовить выбранный маршрут',
    )
})
test('не принимает подготовку при отказе прибора даже с подтверждённым токеном', async () => {
    request.mockImplementation(async (_command, parse) => {
        const response = preparedResponse()
        return parse({...response, deviceReport: {...response.deviceReport, isSuccess: false}})
    })
    await expect(std500ModelExchange.prepare(selection)).rejects.toThrow(
        'Не удалось подготовить выбранный маршрут',
    )
})
test('блокирует повтор при неопределённом результате записи', async () => {
    request.mockImplementation(async (_command, parse) => parse(preparedResponse()))
    const prepared = await std500ModelExchange.prepare(selection)
    request.mockImplementation(async (_command, parse) =>
        parse({isSuccess: false, deviceType: 'STD500', blockReasons: [], deviceReport: null}),
    )
    expect(await std500ModelExchange.execute(prepared)).toMatchObject({
        state: 'uncertain',
        writeLocked: true,
    })
})
