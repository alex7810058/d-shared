import {beforeEach, expect, test, vi} from 'vitest'

import type {diezApi} from '@/shared/api'

import {routeExchangeRepository} from '../route-exchange-repository'

const request = vi.hoisted(() => vi.fn<typeof diezApi.request>())
vi.mock('@/shared/api', async (original) => ({
    ...(await original<typeof import('@/shared/api')>()),
    diezApi: {request},
}))
const sha = 'B'.repeat(64)
const input = {
    family: 'STD500' as const,
    deviceKey: '787',
    routeName: 'Обход цеха',
    selections: [
        {uid: 73, measureRouteId: 7002},
        {uid: 1348, measureRouteId: 7036},
    ],
}
const preparation = () => ({
    isSuccess: true,
    deviceType: 'STD500',
    deviceKey: '787',
    blockReasons: [],
    deviceReport: {},
    preparedArm: {
        semanticSha256: sha,
        opaqueArmToken: 'opaque',
        operation: 'upload',
        deviceKey: '787',
    },
})
function respond(data: unknown) {
    request.mockImplementation(async (_command, parse) => parse(data))
}
beforeEach(() => {
    request.mockReset()
})

test('проверяет состав задания без ключа и без запросов к аппаратным методам', async () => {
    respond({selectedRouteCount: 2, physicalPointCount: 8})
    expect(await routeExchangeRepository.preview(input)).toEqual({
        selectedRouteCount: 2,
        physicalPointCount: 8,
    })
    expect(request.mock.calls[0]?.[0]).toEqual({
        iface: 'hub',
        method: 'std500RouteTaskPreviewRequest',
        data: {routeName: input.routeName, selections: input.selections},
    })
    request.mockClear()
    await expect(routeExchangeRepository.preview({...input, routeName: '   '})).rejects.toThrow(
        /название|Invalid|другому|подготовить/,
    )
    expect(request).not.toHaveBeenCalled()
})

test('передаёт всё задание и точно переносит непрозрачный токен и SHA подготовки', async () => {
    respond(preparation())
    const prepared = await routeExchangeRepository.prepare(input)
    expect(request.mock.calls[0]?.[0]).toEqual({
        iface: 'hub',
        method: 'std500ProductionRouteUploadPrepareRequest',
        data: {deviceKey: '787', routeName: input.routeName, selections: input.selections},
    })
    respond({
        ...preparation(),
        deviceReport: {status: 'Committed', deviceCommitted: true, databaseBindingUpdated: true},
    })
    expect(await routeExchangeRepository.execute(prepared)).toMatchObject({
        state: 'ready',
        writeLocked: false,
    })
    expect(request.mock.calls.at(-1)?.[0]).toEqual({
        iface: 'hub',
        method: 'std500ProductionRouteUploadExecuteRequest',
        data: {
            deviceKey: '787',
            armToken: 'opaque',
            expectedArmSha256: sha,
            confirmation: 'WRITE_PREPARED_STD500_PRODUCTION_ROUTE',
        },
    })
})

test.each(['family', 'key', 'operation', 'sha', 'failure'])(
    'отклоняет некорректную подготовку СТД-500: %s',
    async (kind) => {
        const response = preparation()
        if (kind === 'family') response.deviceType = 'STD3300'
        if (kind === 'key') response.preparedArm.deviceKey = '999'
        if (kind === 'operation') response.preparedArm.operation = 'delete'
        if (kind === 'sha') response.preparedArm.semanticSha256 = 'bad'
        if (kind === 'failure') response.isSuccess = false
        respond(response)
        await expect(routeExchangeRepository.prepare(input)).rejects.toThrow(
            /название|Invalid|другому|подготовить/,
        )
    },
)

test('не выдаёт запись без привязки за полный успех и неизвестный inventory за пустой список', async () => {
    respond(preparation())
    const prepared = await routeExchangeRepository.prepare(input)
    respond({
        ...preparation(),
        isSuccess: false,
        deviceReport: {
            status: 'DeviceCommittedBindingPersistenceFailed',
            deviceCommitted: true,
            databaseBindingUpdated: false,
        },
    })
    expect(await routeExchangeRepository.execute(prepared)).toMatchObject({
        state: 'partial',
        writeLocked: true,
    })
    respond(preparation())
    expect(await routeExchangeRepository.readInventory(input)).toMatchObject({
        state: 'partial',
        routes: null,
    })
})
