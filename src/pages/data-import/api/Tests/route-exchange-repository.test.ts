import {beforeEach, expect, test, vi} from 'vitest'

import type {diezApi} from '@/shared/api'

import {routeExchangeRepository} from '../route-exchange-repository'

const request = vi.hoisted(() => vi.fn<typeof diezApi.request>())
vi.mock('@/shared/api', async (original) => ({
    ...(await original<typeof import('@/shared/api')>()),
    diezApi: {request},
}))
const sha = 'A'.repeat(64)
const input = {
    family: 'STD3300' as const,
    deviceKey: '123',
    routeName: 'Обход',
    selections: [
        {uid: 73, measureRouteId: 7002},
        {uid: 15, measureRouteId: 241},
    ],
}
const report = (deviceReport: unknown = {}) => ({
    isSuccess: true,
    deviceType: 'STD3300',
    deviceKey: '123',
    deviceId: 1,
    persistRequested: false,
    canPersist: false,
    writePerformed: false,
    databaseWriteCommandsSent: [],
    blockReasons: [],
    deviceReport,
})
const arm = {
    semanticSha256: sha,
    deviceId: '123',
    routeName: input.routeName,
    selections: input.selections,
    serverExtension: {retained: true},
}
const preparation = () =>
    report({
        productionRouteUploadPrepare: {isSuccess: true},
        productionRouteUploadPreparedArm: arm,
    })
function respond(data: unknown) {
    request.mockImplementation(async (_command, parse) => parse(data))
}
beforeEach(() => {
    request.mockReset()
})

test('передаёт упорядоченный состав и полные подготовленные данные сервера', async () => {
    respond(preparation())
    const prepared = await routeExchangeRepository.prepare(input)
    expect(request.mock.calls[0]?.[0]).toEqual({
        iface: 'hub',
        method: 'std3300ProductionRouteUploadPrepareRequest',
        data: {deviceKey: '123', routeName: 'Обход', selections: input.selections},
    })
    respond(
        report({
            productionRouteUploadExecution: {
                status: 'Committed',
                deviceCommitted: true,
                databaseBindingUpdated: true,
                deviceWriteOutcomeUnknown: false,
            },
        }),
    )
    const isCurrent = () => true
    expect((await routeExchangeRepository.execute(prepared, isCurrent)).state).toBe('ready')
    expect(request.mock.calls.at(-1)?.[2]?.isCurrent).toBe(isCurrent)
    expect(request.mock.calls.at(-1)?.[0]).toEqual({
        iface: 'hub',
        method: 'std3300ProductionRouteUploadExecuteRequest',
        data: {
            deviceKey: '123',
            arm,
            expectedArmSha256: sha,
            confirmation: 'WRITE_PREPARED_STD3300_PRODUCTION_ROUTE',
        },
    })
    expect(request.mock.calls.at(-1)?.[2]?.timeoutMs).toBeGreaterThan(180000)
})

test.each([
    {routeName: 'Другое задание'},
    {selections: [input.selections[0]]},
    {selections: input.selections.toReversed()},
    {selections: [{uid: 99, measureRouteId: 7002}, input.selections[1]]},
    {deviceId: '999'},
    {semanticSha256: 'bad'},
])('отклоняет подготовку с изменением %j', async (changes) => {
    respond(
        report({
            productionRouteUploadPrepare: {isSuccess: true},
            productionRouteUploadPreparedArm: {...arm, ...changes},
        }),
    )
    await expect(routeExchangeRepository.prepare(input)).rejects.toThrow(/Invalid|другому/)
    expect(request).toHaveBeenCalledTimes(1)
})

test('отклоняет пустой состав и неуспешную подготовку', async () => {
    await expect(routeExchangeRepository.prepare({...input, selections: []})).rejects.toThrow(
        /Добавьте маршрут в задание/,
    )
    expect(request).not.toHaveBeenCalled()
    respond(report({productionRouteUploadPrepare: {isSuccess: false}}))
    await expect(routeExchangeRepository.prepare(input)).rejects.toThrow(/Invalid input/)
    expect(request).toHaveBeenCalledTimes(1)
})

test('отклоняет ответ чужого прибора и изменение arm до execute', async () => {
    respond({...preparation(), deviceKey: '999'})
    await expect(routeExchangeRepository.prepare(input)).rejects.toThrow(
        /Invalid|другому|соответствует/,
    )
    respond(preparation())
    const prepared = await routeExchangeRepository.prepare(input)
    request.mockClear()
    if (prepared.family !== 'STD3300') throw new Error('Ожидалась подготовка СТД-3300')
    await expect(
        routeExchangeRepository.execute({...prepared, selections: input.selections.toReversed()}),
    ).rejects.toThrow(/другому/)
    expect(request).not.toHaveBeenCalled()
})

test.each([
    [
        {
            status: 'DeviceCommittedBindingPersistenceFailed',
            deviceCommitted: true,
            databaseBindingUpdated: false,
        },
        'partial',
        true,
    ],
    [
        {
            status: 'ExecutionExceptionAmbiguous',
            deviceCommitted: false,
            deviceWriteOutcomeUnknown: true,
        },
        'uncertain',
        true,
    ],
    [{status: 'UnknownStatus'}, 'uncertain', true],
    [
        {
            status: 'BlockedBeforeCmd31',
            deviceCommitted: false,
            deviceWriteOutcomeUnknown: false,
        },
        'error',
        false,
    ],
    [
        {
            status: 'DeviceNonCommit',
            deviceCommitted: false,
            databaseBindingUpdated: false,
            deviceWriteOutcomeUnknown: false,
        },
        'error',
        false,
    ],
] as const)('различает исход %j, а не только isSuccess', async (execution, state, writeLocked) => {
    respond(preparation())
    const prepared = await routeExchangeRepository.prepare(input)
    respond(report({productionRouteUploadExecution: execution}))
    expect(await routeExchangeRepository.execute(prepared)).toMatchObject({state, writeLocked})
})

test('читает список без записи, не превращает повреждённый ответ в пустой список', async () => {
    respond(
        report({
            isSuccess: true,
            deviceRouteInventory: [
                {
                    kind: 'NormalRoute',
                    sourceRouteNumber: 2,
                    sourceRouteName: 'Обход',
                    pointCount: 8,
                    measuredPointCount: 3,
                },
            ],
        }),
    )
    expect(await routeExchangeRepository.readInventory(input)).toMatchObject({
        state: 'ready',
        routes: [{number: 2, name: 'Обход', pointCount: 8, measuredPointCount: 3}],
    })
    expect(request.mock.calls.at(-1)?.[0]).toEqual({
        iface: 'hub',
        method: 'std3300RouteInventoryRequest',
        data: {deviceKey: '123'},
    })
    respond(
        report({
            isSuccess: true,
            deviceModel: ' СТД-3300 ',
            deviceNumber: 0,
            programVersion: 'повреждённое поле',
            deviceRouteInventory: [],
        }),
    )
    expect(await routeExchangeRepository.readInventory(input)).toMatchObject({
        state: 'empty',
        routes: [],
        device: {model: 'СТД-3300', number: 0, programVersion: undefined},
    })
    respond(report())
    expect(await routeExchangeRepository.readInventory(input)).toMatchObject({
        state: 'partial',
        routes: null,
    })
})
