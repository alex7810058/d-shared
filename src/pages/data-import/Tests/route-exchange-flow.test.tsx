import {act, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {
    apiIfaces,
    apiMethods,
    diezApi,
    queryClient,
    queryKeys,
    RequestContextChangedError,
} from '@/shared/api'

import {decodeRouteTaskMrs, encodeRouteTaskMrs} from '../utils/route-task-mrs'

vi.mock('@/shared/api/unit-list', () => ({
    getUnitList: async () => {
        const {equipmentRepository} =
            await import('@/features/equipment-tree/api/equipment-repository')
        return equipmentRepository.getUnits()
    },
}))
vi.mock('@/features/equipment-tree/api/equipment-dto-parser', async (importOriginal) => ({
    ...(await importOriginal()),
    parseUnitList: (data: unknown) => data,
}))
vi.mock('@/features/equipment-tree/utils/utils', async (importOriginal) => ({
    ...(await importOriginal()),
    parseEquipmentList: (data: unknown, kind: string) =>
        kind === 'unit' ? data : (data as unknown[]),
}))

vi.mock('@/features/equipment-tree/api/equipment-repository', () => ({
    equipmentRepository: {
        getPlacements: async () => [
            {
                id: 'placement:1',
                sourceId: '1',
                name: 'Цех',
                parentId: null,
                kind: 'placement',
                order: 0,
            },
        ],
        getUnits: async () => [
            {
                id: 'unit:12',
                sourceId: '12',
                unitId: 'KP-01',
                name: 'Насос',
                parentId: 'placement:1',
                kind: 'unit',
                order: 0,
            },
            ...(mrsSecondAggregate
                ? [
                      {
                          id: 'unit:13',
                          sourceId: '13',
                          unitId: 'VN-02',
                          name: 'Вентилятор',
                          parentId: 'placement:1',
                          kind: 'unit',
                          order: 1,
                      },
                  ]
                : []),
        ],
    },
}))
const sha = 'A'.repeat(64)
const report = (deviceReport: unknown) => ({
    isSuccess: true,
    deviceType: 'STD3300',
    deviceKey: '123',
    blockReasons: [],
    deviceReport,
})
type Prepare3300Input = {deviceKey: string} & (
    | {routeName: string; selections: {uid: number; measureRouteId: number}[]; usedChannels?: 1 | 2}
    | {uid: number; measureRouteId: number}
)
function prepared(input: Prepare3300Input) {
    const source =
        'selections' in input
            ? {
                  routeName: input.routeName,
                  selections: input.selections,
                  ...(input.usedChannels === undefined ? {} : {usedChannels: input.usedChannels}),
              }
            : {
                  uid: input.uid,
                  measureRouteId: input.measureRouteId,
                  routeName: input.measureRouteId === 8 ? 'Основной' : 'Контрольный',
              }
    return report({
        productionRouteUploadPrepare: {isSuccess: true, ...source},
        productionRouteUploadPreparedArm: {
            semanticSha256: sha,
            deviceId: input.deviceKey,
            ...source,
        },
    })
}
const deleteArm = (sourceRouteNumber: number) => ({
    schemaVersion: 1,
    deviceId: '123',
    sourceRouteNumber,
    sourceRouteName: sourceRouteNumber === 2 ? 'Обход прибора' : 'Контрольный обход',
    pointCount: 8,
    measuredPointCount: 3,
    initialInventorySemanticSha256: sha,
    freshInventorySemanticSha256: sha,
    routeInfoSemanticSha256: sha,
    deletePayloadBase64: sourceRouteNumber === 2 ? 'AgA=' : 'BQA=',
    deletePayloadSha256: sha,
    safetyPolicySemanticSha256: sha,
    semanticSha256: sha,
})
const preparedDelete = (arm: ReturnType<typeof deleteArm>) =>
    report({isSuccess: true, normalRouteDeletePreparedArm: arm})
let deleteSupported: boolean
let prepareDelete: (slot: number) => Promise<unknown>
let executeDelete: (slot: number) => Promise<unknown>
let prepare: (input: Prepare3300Input) => Promise<unknown>
let execute: () => Promise<unknown>
let before3300Dispatch: Promise<void> | undefined
let supported: boolean
let compositionSupported: boolean
let channelModeSupported: boolean
let mrsRouteTypesAvailable: boolean
let mrsSecondAggregate: 'unique' | 'ambiguous' | undefined
let beforeMrsRouteRead: Promise<void> | undefined
let mrsRoutesUnavailable: boolean
let multiple3300Routes: boolean
let registryAvailable: boolean
let discovery3300: {isSuccess: boolean; deviceKey: string; connectionStatus: string}
let router: ReturnType<typeof createMemoryRouter>
const commands: string[] = []
const requests: {method: string}[] = []
const std510Report = (deviceReport: unknown) => ({
    isSuccess: true,
    deviceType: 'STD510',
    blockReasons: [],
    deviceReport,
})
let before510Prepare: Promise<void> | undefined
let execute510: () => unknown
let discover510: () => Partial<{
    connectionStatus: string
    usbExchangeReady: boolean
    failureCode: string
}>

beforeEach(() => {
    before3300Dispatch = undefined
    before510Prepare = undefined
    supported = true
    deleteSupported = false
    prepareDelete = async (slot) => preparedDelete(deleteArm(slot))
    executeDelete = async (slot) =>
        report({
            isSuccess: true,
            normalRouteDeleteExecution: {
                isSuccess: true,
                sourceRouteNumber: slot,
                status: slot === 2 ? 'Deleted' : 'CommittedAfterUncertain',
                deleteCommandAttempted: true,
                postDeleteExact: true,
                problems: [],
            },
        })
    compositionSupported = true
    channelModeSupported = false
    mrsRouteTypesAvailable = false
    mrsSecondAggregate = undefined
    beforeMrsRouteRead = undefined
    mrsRoutesUnavailable = false
    multiple3300Routes = false
    registryAvailable = true
    discovery3300 = {isSuccess: true, deviceKey: '123', connectionStatus: 'READY'}
    discover510 = () => ({})
    execute510 = () =>
        std510Report({
            success: true,
            deviceWritePerformed: true,
            nativeSlot: 1,
            allCommandsAcknowledged: true,
            pointCommandsAcknowledged: 6,
            expectedPointCount: 6,
            catalogueVerified: true,
        })
    prepare = async (input) => prepared(input)
    execute = async () =>
        report({
            productionRouteUploadExecution: {
                status: 'Committed',
                deviceCommitted: true,
                databaseBindingUpdated: true,
                deviceWriteOutcomeUnknown: false,
            },
        })
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse, options) => {
        if (command.method === apiMethods.std3300ProductionRouteUploadExecuteRequest) {
            if (before3300Dispatch) await before3300Dispatch
            if (options?.isCurrent?.() === false) throw new RequestContextChangedError()
        }
        commands.push(command.method)
        requests.push(command)
        if (
            command.method === apiMethods.getDevices &&
            (command.data as {scope?: string})?.scope === 'types'
        )
            return parse([
                {
                    deviceTypeCode: 18,
                    deviceType: 'STD3300',
                    displayName: 'СТД-3300',
                    runtimeModelId: 18,
                },
                {
                    deviceTypeCode: 21,
                    deviceType: 'STD500',
                    displayName: 'СТД-500',
                    runtimeModelId: 21,
                },
                {
                    deviceTypeCode: 22,
                    deviceType: 'STD510',
                    displayName: 'СТД-510',
                    runtimeModelId: null,
                },
            ])
        switch (command.method) {
            case apiMethods.std510ModelUsbDiscoveryRequest:
                return parse({
                    deviceType: 'STD510',
                    deviceModelId: 22,
                    deviceModel: 'STD-510',
                    connectionStatus: 'CONNECTED',
                    usbConnected: true,
                    usbExchangeReady: true,
                    modelVerifiedByOpcode0: true,
                    usbDevicePath: 'private-usb-path',
                    exchangeAddress: 'private-usb-path',
                    hubUid: 'test-hub',
                    failureCode: null,
                    deviceWritePerformed: false,
                    databaseWritePerformed: false,
                    ...discover510(),
                })
            case apiMethods.std510ModelRouteUploadPrepareRequest: {
                if (before510Prepare) await before510Prepare
                const {sensitivity, routeName, ...input} = command.data as {
                    sensitivity?: number
                    routeName?: string
                } & (
                    | {uid: number; measureRouteId: number}
                    | {selections: {uid: number; measureRouteId: number}[]}
                )
                const first = 'selections' in input ? input.selections[0] : input
                return parse(
                    std510Report({
                        success: true,
                        ...('selections' in input
                            ? {selections: input.selections}
                            : {uid: input.uid, measureRouteId: input.measureRouteId}),
                        routeName:
                            routeName ?? (first?.measureRouteId === 8 ? 'Основной' : 'Контрольный'),
                        pointCount: 6,
                        planSha256: sha,
                        deviceWritePerformed: false,
                        ...(sensitivity === undefined
                            ? {}
                            : {sensitivitySupported: true, sensitivity: Math.fround(sensitivity)}),
                    }),
                )
            }
            case apiMethods.std510ModelRouteUploadExecuteRequest:
                return parse(execute510())
            case apiMethods.portableDeviceAcquisitionRequest:
                return parse(
                    std510Report({
                        success: true,
                        routes: [{slot: 1, used: true, name: 'Основной', measuredPoints: 0}],
                    }),
                )
            case apiMethods.getStd500FrontendCapabilities:
                return parse({
                    frontendApiContractVersion: 1,
                    measureRouteAcquisitionSupported: false,
                    routeBindingReadSupported: true,
                    routeTaskCompositionSupported: true,
                    modelOnlyWorkflowSupported: true,
                    productionUploadPrepareExecuteSupported: true,
                    routeInventorySupported: true,
                })
            case apiMethods.std500MeasureRouteBindingsRequest:
                return parse([])
            case apiMethods.std500RouteTaskPreviewRequest:
                return parse({selectedRouteCount: 1, physicalPointCount: 2})
            case apiMethods.std500ModelRouteUploadPrepareRequest:
                return parse({
                    isSuccess: true,
                    deviceType: 'STD500',
                    blockReasons: [],
                    deviceReport: {readOnly: true, deviceWriteCommandsSent: false},
                    selection: {
                        uid: 12,
                        measureRouteId: 8,
                        routeName: (command.data as {routeName: string}).routeName,
                    },
                    routeTaskPreview: {selectedRouteCount: 1, physicalPointCount: 2},
                    preparedArm: {
                        semanticSha256: sha,
                        opaqueArmToken: 'opaque',
                        operation: 'upload',
                    },
                })
            case apiMethods.std500ModelRouteUploadExecuteRequest:
                return parse({
                    isSuccess: true,
                    deviceType: 'STD500',
                    blockReasons: [],
                    deviceReport: {
                        status: 'Committed',
                        deviceCommitted: true,
                        databaseBindingUpdated: true,
                    },
                })
            case apiMethods.std500ProductionRouteUploadPrepareRequest:
                return parse({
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
            case apiMethods.std500ProductionRouteUploadExecuteRequest:
                return parse({
                    isSuccess: true,
                    deviceType: 'STD500',
                    deviceKey: '787',
                    blockReasons: [],
                    deviceReport: {
                        status: 'Committed',
                        deviceCommitted: true,
                        databaseBindingUpdated: true,
                    },
                })
            case apiMethods.getDevices:
                if (!registryAvailable) throw new Error('Реестр недоступен')
                return parse([
                    {
                        id: 4,
                        name: 'СТД-3300 №123',
                        physical_model: 'СТД-3300',
                        device_type: 'STD3300',
                        device_key: '123',
                    },
                    {
                        id: 5,
                        name: 'СТД-500 №787',
                        physical_model: 'СТД-500',
                        device_type: 'STD500',
                        device_key: '787',
                    },
                ])
            case apiMethods.portableDeviceDiscoveryRequest:
                return parse({
                    isSuccess: discovery3300.isSuccess,
                    deviceType: 'STD3300',
                    deviceModelId: '18',
                    deviceKey: discovery3300.deviceKey,
                    deviceWriteCommandsSent: false,
                    deviceReport: {connectionStatus: discovery3300.connectionStatus},
                })
            case apiMethods.getStd3300FrontendCapabilities:
                return parse({
                    frontendApiContractVersion: 2,
                    measureRouteAcquisitionSupported: true,
                    routeBindingReadSupported: true,
                    routeTaskCompositionSupported: compositionSupported,
                    routeTaskChannelModeSupported: channelModeSupported,
                    productionUploadPrepareExecuteSupported: supported,
                    routeInventorySupported: supported,
                    normalRouteDeletePrepareExecuteSupported: deleteSupported,
                })
            case apiMethods.getMeasureRoutes:
                if (beforeMrsRouteRead) await beforeMrsRouteRead
                if (mrsRoutesUnavailable) throw new Error('Каталог недоступен')
                if (mrsSecondAggregate) {
                    const {uid, targetDeviceTypeCode} = command.data as {
                        uid: number
                        targetDeviceTypeCode?: number
                    }
                    const deviceType = targetDeviceTypeCode === 22 ? 'STD510' : 'STD500'
                    const primaryIds = mrsSecondAggregate === 'ambiguous' ? [8, 10] : [8]
                    const ids = uid === 12 ? primaryIds : [19]
                    return parse(
                        ids.map((id) => ({
                            id,
                            uid,
                            name: uid === 12 ? 'Основной' : 'Контрольный',
                            routeTypeId: uid === 12 ? 1071 : 1072,
                            routeContractVersion: 5,
                            ...(targetDeviceTypeCode === undefined ? {} : {targetDeviceTypeCode}),
                            items: [{id: id * 10, measurementConfig: {deviceType}}],
                        })),
                    )
                }
                if ((command.data as {targetDeviceTypeCode?: number}).targetDeviceTypeCode === 22)
                    return parse([
                        {
                            id: 8,
                            uid: 12,
                            name: 'Основной',
                            routeContractVersion: 5,
                            targetDeviceTypeCode: 22,
                            items: [{id: 81, measurementConfig: {deviceType: 'STD510'}}],
                        },
                        {
                            id: 9,
                            uid: 12,
                            name: 'Контрольный',
                            routeContractVersion: 5,
                            targetDeviceTypeCode: 22,
                            items: [
                                {id: 91, measurementConfig: {deviceType: 'STD510'}},
                                {id: 92, measurementConfig: {deviceType: 'STD510'}},
                            ],
                        },
                    ])
                return parse([
                    {
                        id: 8,
                        uid: 12,
                        name: 'Основной',
                        routeContractVersion: 5,
                        ...(mrsRouteTypesAvailable ? {routeTypeId: 1071} : {}),
                        items: [{id: 81, measurementConfig: {deviceType: 'STD3300'}}],
                    },
                    ...(multiple3300Routes
                        ? [
                              {
                                  id: 9,
                                  uid: 12,
                                  name: 'Контрольный',
                                  routeContractVersion: 5,
                                  ...(mrsRouteTypesAvailable ? {routeTypeId: 1071} : {}),
                                  items: [
                                      {id: 91, measurementConfig: {deviceType: 'STD3300'}},
                                      {id: 92, measurementConfig: {deviceType: 'STD3300'}},
                                  ],
                              },
                          ]
                        : []),
                ])
            case apiMethods.getList:
                if (mrsRouteTypesAvailable && command.iface === apiIfaces.catalog)
                    return parse([{id: 1, type: 'route'}])
                if (mrsRouteTypesAvailable && command.iface === apiIfaces.catalogItem)
                    return parse([
                        {id: 1071, catalog_id: 1, name: 'Основной'},
                        {id: 1072, catalog_id: 1, name: 'Специальный'},
                    ])
                return parse([])
            case apiMethods.std3300MeasureRouteBindingsRequest:
                return parse([{measureRouteId: 8, uid: 12, deviceKey: '123'}])
            case apiMethods.std3300ProductionRouteUploadPrepareRequest:
                return parse(await prepare(command.data as Prepare3300Input))
            case apiMethods.std3300ProductionRouteUploadExecuteRequest:
                return parse(await execute())
            case apiMethods.std3300NormalRouteDeletePrepareRequest:
                return parse(
                    await prepareDelete(
                        (command.data as {sourceRouteNumber: number}).sourceRouteNumber,
                    ),
                )
            case apiMethods.std3300NormalRouteDeleteExecuteRequest:
                if (options?.isCurrent?.() === false) throw new RequestContextChangedError()
                return parse(
                    await executeDelete(
                        (command.data as {arm: {sourceRouteNumber: number}}).arm.sourceRouteNumber,
                    ),
                )
            case apiMethods.std3300RouteInventoryRequest:
                return parse(
                    report({
                        isSuccess: true,
                        deviceModel: 'СТД-3300М',
                        deviceNumber: 33017,
                        programVersion: 0x0207,
                        deviceRouteInventory: [
                            {
                                kind: 'OffRoute',
                                sourceRouteNumber: -1,
                                sourceRouteName: '[OFF_ROUTE]',
                                pointCount: 0,
                                measuredPointCount: 0,
                                routeInfoSemanticSha256: sha,
                            },
                            {
                                kind: 'LongWave',
                                sourceRouteNumber: -2,
                                sourceRouteName: '[LONG_WAVE]',
                                pointCount: 0,
                                measuredPointCount: 0,
                            },
                            {
                                kind: 'RunDown',
                                sourceRouteNumber: -4,
                                sourceRouteName: '[RUN_DOWN]',
                                pointCount: 98,
                                measuredPointCount: -1,
                            },
                            {
                                kind: 'NormalRoute',
                                sourceRouteNumber: 2,
                                sourceRouteName: 'Обход прибора',
                                pointCount: 8,
                                measuredPointCount: 3,
                                routeInfoSemanticSha256: sha,
                            },
                            ...(deleteSupported
                                ? [
                                      {
                                          kind: 'NormalRoute',
                                          sourceRouteNumber: 5,
                                          sourceRouteName: 'Контрольный обход',
                                          pointCount: 8,
                                          measuredPointCount: 3,
                                          routeInfoSemanticSha256: sha,
                                      },
                                      {
                                          kind: 'NormalRoute',
                                          sourceRouteNumber: 7,
                                          sourceRouteName: 'Без контрольной суммы',
                                          pointCount: 1,
                                          measuredPointCount: 0,
                                      },
                                  ]
                                : []),
                        ],
                    }),
                )
            default:
                throw new Error('Неожиданный запрос ' + command.method)
        }
    })
})
afterEach(() => {
    toast.dismiss()
    router?.dispose()
    toast.dismiss()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
    commands.length = 0
    requests.length = 0
})
function open(device = '4') {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    router = createMemoryRouter(routes, {
        initialEntries: [`/data-import?mode=routes&node=unit%3A12&device=${device}&route=8`],
    })
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
}

async function prepare510() {
    open('type%3A22')
    await addSelectedRoute()
    expect(screen.queryByRole('button', {name: 'Проверить подключение'})).not.toBeInTheDocument()
    expect(await screen.findByText('СТД-510 подключён')).toBeVisible()
    expect(commands).not.toContain(apiMethods.std510ModelRouteUploadPrepareRequest)
    const before = commands.length
    await send()
    const dialog = await screen.findByRole('dialog', {name: 'Записать маршрут в СТД-510?'})
    expect(commands.slice(before)).toContain(apiMethods.std510ModelUsbDiscoveryRequest)
    return dialog
}

test('передаёт весь состав СТД-510 по порядку при выделенной второй строке', async () => {
    open('type%3A22')
    await addSelectedRoute()
    await userEvent.click(screen.getByRole('combobox', {name: 'Тип маршрута агрегата'}))
    await userEvent.click(await screen.findByRole('option', {name: /Контрольный/}))
    await addSelectedRoute()
    const table = screen.getByRole('table', {name: 'Состав маршрута'})
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled()
    expect(
        within(screen.getByRole('region', {name: 'Выбор маршрута'})).getAllByRole('combobox'),
    ).toEqual([screen.getByRole('combobox', {name: 'Тип маршрута агрегата'})])
    await userEvent.click(within(table).getByRole('row', {name: /Контрольный/}))
    expect(rows[2]).toHaveAttribute('aria-selected', 'true')
    const name = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
    expect(name).toHaveValue('Маршрут')
    await userEvent.clear(name)
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    await userEvent.type(name, 'Утренний обход')
    await userEvent.clear(screen.getByLabelText('Чувствительность, мВ/g'))
    await userEvent.type(screen.getByLabelText('Чувствительность, мВ/g'), '12.5')

    await send()
    const dialog = await screen.findByRole('dialog', {name: 'Записать маршрут в СТД-510?'})
    expect(dialog).toHaveTextContent('Утренний обход')
    expect(commands).not.toContain(apiMethods.std510ModelRouteUploadExecuteRequest)
    await userEvent.click(within(dialog).getByRole('button', {name: 'Записать маршрут'}))
    expect(await screen.findByText('Маршрут записан в анализатор.')).toBeVisible()

    const data = {
        selections: [
            {uid: 12, measureRouteId: 8},
            {uid: 12, measureRouteId: 9},
        ],
        hubUid: 'test-hub',
        routeName: 'Утренний обход',
        sensitivity: 12.5,
    }
    const {std510ModelRouteUploadPrepareRequest, std510ModelRouteUploadExecuteRequest} = apiMethods
    expect(
        requests.filter((request) => {
            const {method} = request as {method: string}
            return (
                method === std510ModelRouteUploadPrepareRequest ||
                method === std510ModelRouteUploadExecuteRequest
            )
        }),
    ).toEqual([
        {iface: apiIfaces.hub, method: std510ModelRouteUploadPrepareRequest, data},
        {
            iface: apiIfaces.hub,
            method: std510ModelRouteUploadExecuteRequest,
            data: {...data, apply: true, expectedPlanSha256: sha},
        },
    ])
})

test('записывает подготовленный маршрут СТД-510 только после подтверждения', async () => {
    const dialog = await prepare510()
    expect(dialog).toHaveTextContent('Маршрут')
    expect(screen.queryByText(/private-usb-path|test-hub/)).not.toBeInTheDocument()
    expect(commands).not.toContain(apiMethods.std510ModelRouteUploadExecuteRequest)
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std510ModelRouteUploadPrepareRequest,
        data: {uid: 12, measureRouteId: 8, hubUid: 'test-hub', routeName: 'Маршрут'},
    })
    await userEvent.click(within(dialog).getByRole('button', {name: 'Записать маршрут'}))
    expect(await screen.findByText('Маршрут записан в анализатор.')).toBeVisible()
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std510ModelRouteUploadExecuteRequest,
        data: {
            uid: 12,
            measureRouteId: 8,
            hubUid: 'test-hub',
            routeName: 'Маршрут',
            apply: true,
            expectedPlanSha256: sha,
        },
    })
})

test('передаёт чувствительность СТД-510 в подготовку и запись одного плана', async () => {
    open('type%3A22')
    await addSelectedRoute()
    await userEvent.clear(screen.getByLabelText('Чувствительность, мВ/g'))
    await userEvent.type(screen.getByLabelText('Чувствительность, мВ/g'), '100')
    await send()
    const dialog = await screen.findByRole('dialog', {name: 'Записать маршрут в СТД-510?'})
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std510ModelRouteUploadPrepareRequest,
        data: {
            uid: 12,
            measureRouteId: 8,
            hubUid: 'test-hub',
            routeName: 'Маршрут',
            sensitivity: 100,
        },
    })
    await userEvent.click(within(dialog).getByRole('button', {name: 'Записать маршрут'}))
    await waitFor(() =>
        expect(requests).toContainEqual({
            iface: apiIfaces.hub,
            method: apiMethods.std510ModelRouteUploadExecuteRequest,
            data: {
                uid: 12,
                measureRouteId: 8,
                hubUid: 'test-hub',
                routeName: 'Маршрут',
                sensitivity: 100,
                apply: true,
                expectedPlanSha256: sha,
            },
        }),
    )
})

test('передаёт явное имя для одного маршрута СТД-510', async () => {
    open('type%3A22')
    await addSelectedRoute()
    await userEvent.clear(screen.getByRole('textbox', {name: 'Название маршрута анализатора'}))
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    await nameTask('Обход насоса')
    await send()
    const dialog = await screen.findByRole('dialog', {name: 'Записать маршрут в СТД-510?'})
    expect(dialog).toHaveTextContent('Обход насоса')
    const data = {uid: 12, measureRouteId: 8, hubUid: 'test-hub', routeName: 'Обход насоса'}
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std510ModelRouteUploadPrepareRequest,
        data,
    })
    await userEvent.click(within(dialog).getByRole('button', {name: 'Записать маршрут'}))
    await waitFor(() =>
        expect(requests).toContainEqual({
            iface: apiIfaces.hub,
            method: apiMethods.std510ModelRouteUploadExecuteRequest,
            data: {...data, apply: true, expectedPlanSha256: sha},
        }),
    )
})

test('отмена подтверждения СТД-510 не запускает запись', async () => {
    const dialog = await prepare510()
    await userEvent.click(within(dialog).getByRole('button', {name: 'Отмена'}))
    expect(
        screen.queryByRole('dialog', {name: 'Записать маршрут в СТД-510?'}),
    ).not.toBeInTheDocument()
    expect(commands).not.toContain(apiMethods.std510ModelRouteUploadExecuteRequest)
})

test.each(['имени', 'состава'])(
    'изменение %s во время подготовки СТД-510 отменяет устаревший план',
    async (change) => {
        let finish!: () => void
        before510Prepare = new Promise((resolve) => {
            finish = resolve
        })
        open('type%3A22')
        await addSelectedRoute()
        await send()
        await waitFor(() =>
            expect(commands).toContain(apiMethods.std510ModelRouteUploadPrepareRequest),
        )
        if (change === 'имени') {
            await nameTask('Новое имя')
        } else {
            await userEvent.click(
                screen.getByRole('button', {name: 'Удалить из маршрута: Насос, Основной'}),
            )
        }
        await act(async () => finish())
        expect(
            screen.queryByRole('dialog', {name: 'Записать маршрут в СТД-510?'}),
        ).not.toBeInTheDocument()
        expect(commands).not.toContain(apiMethods.std510ModelRouteUploadExecuteRequest)
    },
)

test('отмена запроса СТД-510 до отправки не блокирует повторную подготовку', async () => {
    execute510 = () => {
        throw new RequestContextChangedError()
    }
    const dialog = await prepare510()
    await userEvent.click(within(dialog).getByRole('button', {name: 'Записать маршрут'}))
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled(),
    )
    expect(
        screen.queryByText('Результат записи не подтверждён. Проверьте каталог прибора.'),
    ).not.toBeInTheDocument()
})

test('при отключённом СТД-510 показывает тост без служебных данных', async () => {
    discover510 = () => ({
        connectionStatus: 'DISCONNECTED',
        usbExchangeReady: false,
        failureCode: 'STD510_INTERNAL_CODE',
    })
    open('type%3A22')
    await addSelectedRoute()
    await send()
    expect(await screen.findByText('Анализатор не подключён')).toBeVisible()
    expect(
        screen.queryByText(/STD510_INTERNAL_CODE|private-usb-path|test-hub/),
    ).not.toBeInTheDocument()
    expect(commands).not.toContain(apiMethods.std510ModelRouteUploadPrepareRequest)
})

test.each([
    [
        'таймаут',
        () => {
            throw new Error('Таймаут')
        },
    ],
    [
        'неполное подтверждение',
        () =>
            std510Report({
                success: true,
                deviceWritePerformed: true,
                nativeSlot: 1,
                allCommandsAcknowledged: true,
                pointCommandsAcknowledged: 5,
                expectedPointCount: 6,
                catalogueVerified: true,
            }),
    ],
])(
    'при неопределённой записи СТД-510 (%s) читает каталог и блокирует повтор',
    async (_reason, outcome) => {
        execute510 = outcome
        const dialog = await prepare510()
        await userEvent.click(within(dialog).getByRole('button', {name: 'Записать маршрут'}))
        expect(
            await screen.findByText('Результат записи не подтверждён. Проверьте каталог прибора.'),
        ).toBeVisible()
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
        await userEvent.click(screen.getByRole('button', {name: 'Прочитать каталог'}))
        expect(
            await screen.findByRole('table', {name: 'Маршруты в анализаторе'}),
        ).toHaveTextContent('Основной')
        expect(requests).toContainEqual({
            iface: apiIfaces.hub,
            method: apiMethods.portableDeviceAcquisitionRequest,
            data: {
                deviceType: 'STD510',
                persist: false,
                hubUid: 'test-hub',
                deviceRequest: {mode: 'route-inventory-readonly-v1'},
            },
        })
        expect(
            commands.filter((method) => method === apiMethods.std510ModelRouteUploadExecuteRequest),
        ).toHaveLength(1)
    },
)
async function addSelectedRoute() {
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Добавить маршрут'})).toBeEnabled(),
    )
    await userEvent.click(screen.getByRole('button', {name: 'Добавить маршрут'}))
}

async function nameTask(value = 'Обход') {
    const input = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
    await userEvent.clear(input)
    await userEvent.type(input, value)
}

async function send() {
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled(),
    )
    await userEvent.click(screen.getByRole('button', {name: 'Маршрут в анализатор'}))
}

test('передаёт одну строку СТД-3300 под начальным именем без повторного выбора', async () => {
    open('type:18')
    await userEvent.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    expect(screen.getByRole('option', {name: 'СТД-3300'})).toBeVisible()
    expect(screen.queryByRole('option', {name: 'СТД-3300 №123'})).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    expect(screen.getByRole('textbox', {name: 'Название маршрута анализатора'})).toHaveValue(
        'Маршрут',
    )
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    await addSelectedRoute()
    expect(screen.queryByRole('combobox', {name: 'Маршрут для передачи'})).not.toBeInTheDocument()
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadPrepareRequest)
    await send()
    expect(await screen.findByText('Маршрут загружен в анализатор.')).toBeVisible()
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.portableDeviceDiscoveryRequest,
        data: {deviceType: 'STD3300'},
    })
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std3300ProductionRouteUploadPrepareRequest,
        data: {
            deviceKey: '123',
            routeName: 'Маршрут',
            selections: [{uid: 12, measureRouteId: 8}],
        },
    })
    expect(commands).toContain(apiMethods.std3300ProductionRouteUploadExecuteRequest)
    expect(requests).not.toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.getDevices,
        data: {scope: 'physical'},
    })
})

test('выгружает всё задание СТД-3300 с двумя каналами', async () => {
    channelModeSupported = true
    multiple3300Routes = true
    open('type:18')
    await addSelectedRoute()
    await userEvent.click(screen.getByRole('combobox', {name: 'Тип маршрута агрегата'}))
    await userEvent.click(await screen.findByRole('option', {name: /2 функц\./}))
    await addSelectedRoute()
    const channels = await screen.findByRole('combobox', {name: 'Каналы'})
    expect(channels).toHaveTextContent('1 канал')
    await userEvent.click(channels)
    await userEvent.click(await screen.findByRole('option', {name: '2 канала'}))
    await send()
    expect(await screen.findByText('Маршрут загружен в анализатор.')).toBeVisible()
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std3300ProductionRouteUploadPrepareRequest,
        data: {
            deviceKey: '123',
            routeName: 'Маршрут',
            selections: [
                {uid: 12, measureRouteId: 8},
                {uid: 12, measureRouteId: 9},
            ],
            usedChannels: 2,
        },
    })
})

test('блокирует запись СТД-3300, если подготовка вернула другое число каналов', async () => {
    channelModeSupported = true
    prepare = async (input) => prepared('selections' in input ? {...input, usedChannels: 2} : input)
    open('type:18')
    await addSelectedRoute()
    expect(await screen.findByRole('combobox', {name: 'Каналы'})).toHaveTextContent('1 канал')
    await send()
    expect(
        await screen.findByText('Подготовка относится к другому прибору или заданию'),
    ).toBeVisible()
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadExecuteRequest)
})

test('после очистки имени СТД-3300 ждёт заполнения поля', async () => {
    open('type:18')
    await addSelectedRoute()
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled(),
    )
    await userEvent.clear(screen.getByRole('textbox', {name: 'Название маршрута анализатора'}))
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadPrepareRequest)
})

test('передаёт весь состав СТД-3300 по порядку независимо от выделения строки', async () => {
    multiple3300Routes = true
    open('type:18')
    await nameTask('Мой обход')
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    await addSelectedRoute()
    await userEvent.click(screen.getByRole('combobox', {name: 'Тип маршрута агрегата'}))
    await userEvent.click(await screen.findByRole('option', {name: /2 функц\./}))
    await addSelectedRoute()

    const second = within(screen.getByRole('table', {name: 'Состав маршрута'})).getByRole('row', {
        name: /Контрольный/,
    })
    await userEvent.click(second)
    expect(second).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('combobox', {name: 'Маршрут для передачи'})).not.toBeInTheDocument()
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadPrepareRequest)
    await send()
    expect(await screen.findByText('Маршрут загружен в анализатор.')).toBeVisible()
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std3300ProductionRouteUploadPrepareRequest,
        data: {
            deviceKey: '123',
            routeName: 'Мой обход',
            selections: [
                {uid: 12, measureRouteId: 8},
                {uid: 12, measureRouteId: 9},
            ],
        },
    })
    expect(commands.filter((method) => /std3300ProductionRouteUpload/.test(method))).toEqual([
        apiMethods.std3300ProductionRouteUploadPrepareRequest,
        apiMethods.std3300ProductionRouteUploadExecuteRequest,
    ])
})

test('при нескольких СТД-3300 блокирует обмен маршрутами', async () => {
    discovery3300 = {isSuccess: false, deviceKey: '', connectionStatus: 'AMBIGUOUS'}
    open('type:18')

    expect(
        await screen.findByText('Подключено несколько СТД-3300. Оставьте один прибор.'),
    ).toBeVisible()
    await addSelectedRoute()
    await nameTask()
    expect(screen.getByRole('button', {name: 'Маршрут из анализатора'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadPrepareRequest)

    await userEvent.click(screen.getByRole('tab', {name: 'Приём'}))
    expect(
        await screen.findByText('Подключено несколько СТД-3300. Оставьте один прибор.'),
    ).toBeVisible()
    expect(
        screen.queryByRole('button', {name: 'Повторить проверку подключения'}),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', {name: 'Маршруты'}))

    discovery3300 = {isSuccess: true, deviceKey: '123', connectionStatus: 'READY'}
    await userEvent.click(screen.getByRole('button', {name: 'Повторить проверку подключения'}))
    await waitFor(() => {
        expect(screen.getByRole('button', {name: 'Маршрут из анализатора'})).toBeEnabled()
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled()
    })
})

test('передаёт задание СТД-3300 и читает память отдельно', async () => {
    open()
    await screen.findByRole('button', {name: 'Маршрут из анализатора'})
    const routeType = await screen.findByRole('combobox', {name: 'Тип маршрута агрегата'})
    const name = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
    expect(routeType.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(
        screen.queryByText(/Соберите маршруты|Черновик сохраняется|Выбран из реестра/),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: /^Обновить$/})).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox', {name: 'Анализатор'}))
    expect(screen.getByRole('option', {name: /СТД-500/})).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await addSelectedRoute()
    await nameTask('Мой обход')
    await send()
    expect(await screen.findByText('Маршрут загружен в анализатор.')).toBeVisible()
    expect(commands.filter((method) => /Upload/.test(method))).toEqual([
        apiMethods.std3300ProductionRouteUploadPrepareRequest,
        apiMethods.std3300ProductionRouteUploadExecuteRequest,
    ])
    await userEvent.click(screen.getByRole('button', {name: 'Маршрут из анализатора'}))
    const inventory = await screen.findByRole('table', {name: 'Маршруты в анализаторе'})
    expect(
        within(inventory)
            .getAllByRole('columnheader')
            .map((cell) => cell.textContent),
    ).toEqual(['№', 'Маршрут', 'Всего точек', 'Измерено'])
    expect(
        screen.queryByRole('button', {name: 'Удалить выбранные маршруты'}),
    ).not.toBeInTheDocument()
    const [, ...rows] = within(inventory).getAllByRole('row')
    expect(
        rows.map((row) =>
            within(row)
                .getAllByRole('cell')
                .map((cell) => cell.textContent),
        ),
    ).toEqual([
        ['-1', '[ВНЕ МАРШРУТА]', '0', '0'],
        ['-2', '[ДЛИННАЯ ВОЛНА]', '0', '0'],
        ['-4', '[РАЗГОН/ВЫБЕГ]', '98', '?'],
        ['2', 'Обход прибора', '8', '3'],
    ])
    for (const [label, value] of [
        ['Модель', 'СТД-3300М'],
        ['Заводской номер', '33017'],
        ['Версия программы', '2.7'],
        ['Всего маршрутов', '1'],
    ] as const) {
        expect(screen.getByText(label, {selector: 'dt'}).nextElementSibling?.textContent).toBe(
            value,
        )
    }
    expect(screen.getByRole('textbox', {name: 'Название маршрута анализатора'})).toHaveValue(
        'Мой обход',
    )
    expect(
        within(screen.getByRole('table', {name: 'Состав маршрута'})).getByText('Насос'),
    ).toBeVisible()
    await userEvent.click(screen.getByRole('tab', {name: 'Приём'}))
    expect(screen.queryByRole('table', {name: 'Маршруты в анализаторе'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: /^Приём$/})).toBeEnabled()
})

test('отказ подготовки не запускает execute', async () => {
    prepare = async (input) => ({
        ...prepared(input),
        isSuccess: false,
        blockReasons: ['Нет свободного маршрута'],
    })
    open()
    await addSelectedRoute()
    await nameTask()
    await send()
    expect(await screen.findByText('Нет свободного маршрута')).toBeVisible()
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadExecuteRequest)
})

test('после смены вкладки поздняя подготовка не приводит к записи', async () => {
    let finish = () => {}
    prepare = (input) =>
        new Promise((done) => {
            finish = () => done(prepared(input))
        })
    open()
    await addSelectedRoute()
    await nameTask()
    await send()
    expect(await screen.findByText('Подготовка передачи…')).toBeVisible()
    expect(
        within(screen.getByRole('tabpanel', {name: 'Маршруты'})).queryByText(
            'Подготовка передачи…',
        ),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', {name: 'Приём'}))
    expect(screen.getByRole('button', {name: 'Приём'})).toBeDisabled()
    await userEvent.click(screen.getByRole('tab', {name: 'Маршруты'}))
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    await act(async () => finish())
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled(),
    )
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadExecuteRequest)
})

test.each(['состава', 'имени', 'прибора'])(
    'отмена записи после смены %s во время подготовки',
    async (change) => {
        let finish = () => {}
        prepare = (input) =>
            new Promise((resolve) => {
                finish = () => resolve(prepared(input))
            })
        open('type:18')
        await addSelectedRoute()
        await nameTask()
        await send()
        expect(await screen.findByText('Подготовка передачи…')).toBeVisible()

        if (change === 'состава') {
            await userEvent.click(screen.getByRole('button', {name: /^Удалить из маршрута/}))
        } else if (change === 'имени') {
            await nameTask(' 2')
        } else {
            discovery3300.deviceKey = '124'
            await act(() =>
                queryClient.invalidateQueries({
                    queryKey: queryKeys.dataImport.std3300Connection,
                }),
            )
        }

        await waitFor(() =>
            expect(screen.queryByText('Подготовка передачи…')).not.toBeInTheDocument(),
        )
        await act(async () => finish())
        expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadExecuteRequest)
    },
)

test('смена задания до отправки execute отменяет запись и сохраняет возможность передачи', async () => {
    let dispatch = () => {}
    before3300Dispatch = new Promise((resolve) => {
        dispatch = resolve
    })
    open()
    await addSelectedRoute()
    await nameTask()
    await send()
    expect(await screen.findByText('Запись маршрута в анализатор…')).toBeVisible()

    await nameTask(' 2')
    await act(async () => dispatch())
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled(),
    )
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadExecuteRequest)
    await send()
    expect(await screen.findByText('Маршрут загружен в анализатор.')).toBeVisible()
    expect(commands).toContain(apiMethods.std3300ProductionRouteUploadExecuteRequest)
})

test('старый сервер передаёт одну строку под сохранённым названием', async () => {
    compositionSupported = false
    open()
    await addSelectedRoute()
    expect(await screen.findByText(/Старый сервер использует название «Основной»/)).toBeVisible()
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled()
    await nameTask('Другое название')
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadPrepareRequest)

    const name = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
    await userEvent.clear(name)
    expect(screen.queryByRole('combobox', {name: 'Маршрут для передачи'})).not.toBeInTheDocument()
    await send()
    expect(await screen.findByText('Маршрут загружен в анализатор.')).toBeVisible()
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std3300ProductionRouteUploadPrepareRequest,
        data: {deviceKey: '123', uid: 12, measureRouteId: 8},
    })
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std3300ProductionRouteUploadExecuteRequest,
        data: {
            deviceKey: '123',
            arm: {
                deviceId: '123',
                uid: 12,
                measureRouteId: 8,
                routeName: 'Основной',
                semanticSha256: sha,
            },
            expectedArmSha256: sha,
            confirmation: 'WRITE_PREPARED_STD3300_PRODUCTION_ROUTE',
        },
    })
})

test('старый сервер блокирует задание из нескольких строк и сохраняет чтение памяти', async () => {
    compositionSupported = false
    multiple3300Routes = true
    open()
    await addSelectedRoute()
    await userEvent.click(screen.getByRole('combobox', {name: 'Тип маршрута агрегата'}))
    await userEvent.click(await screen.findByRole('option', {name: /2 функц\./}))
    await addSelectedRoute()
    expect(
        await screen.findByText('Для передачи нескольких маршрутов обновите сервер.'),
    ).toBeVisible()
    expect(screen.queryByRole('combobox', {name: 'Маршрут для передачи'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Маршрут из анализатора'})).toBeEnabled()
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadPrepareRequest)
})

test('старый сервер отменяет запись при обновлении состава во время подготовки', async () => {
    compositionSupported = false
    let finish = () => {}
    prepare = (input) =>
        new Promise((resolve) => {
            finish = () => resolve(prepared(input))
        })
    open()
    await addSelectedRoute()
    await send()
    expect(await screen.findByText('Подготовка передачи…')).toBeVisible()
    await userEvent.click(screen.getByRole('button', {name: /^Удалить из маршрута/}))
    await act(async () => finish())
    expect(commands).not.toContain(apiMethods.std3300ProductionRouteUploadExecuteRequest)
})

test.each(['partial', 'timeout'] as const)(
    'исход %s блокирует повтор, чтение памяти не снимает блокировку',
    async (state) => {
        execute = async () => {
            if (state === 'timeout') throw new Error('TIMEOUT')
            return report({
                productionRouteUploadExecution: {
                    status: 'DeviceCommittedBindingPersistenceFailed',
                    deviceCommitted: true,
                    databaseBindingUpdated: false,
                },
            })
        }
        open()
        await addSelectedRoute()
        await nameTask()
        await send()
        expect(
            await screen.findByText(
                /Не отправляйте маршрут повторно|Результат записи не определён/,
            ),
        ).toBeVisible()
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
        await userEvent.click(screen.getByRole('button', {name: 'Маршрут из анализатора'}))
        await screen.findByRole('table', {name: 'Маршруты в анализаторе'})
        await act(() =>
            router.navigate('/data-import?mode=receive&node=unit%3A12&device=4&route=8'),
        )
        await act(() => router.navigate(-1))
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
        expect(
            commands.filter(
                (method) => method === apiMethods.std3300ProductionRouteUploadExecuteRequest,
            ),
        ).toHaveLength(1)
    },
)

test('не включает команды без подтверждения возможностей сервером', async () => {
    supported = false
    open()
    await addSelectedRoute()
    await nameTask()
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Маршрут из анализатора'})).toBeDisabled()
})

test('отключает обмен при сбое обновления физического реестра', async () => {
    open()
    await addSelectedRoute()
    await nameTask()
    const read = screen.getByRole('button', {name: 'Маршрут из анализатора'})
    const send = screen.getByRole('button', {name: 'Маршрут в анализатор'})
    await waitFor(() => {
        expect(read).toBeEnabled()
        expect(send).toBeEnabled()
    })

    registryAvailable = false
    await act(() =>
        queryClient.invalidateQueries({queryKey: queryKeys.analyzerRegistry, exact: true}),
    )
    expect(await screen.findByText('Часть данных недоступна')).toBeVisible()
    expect(read).toBeDisabled()
    expect(send).toBeDisabled()
    expect(screen.getByRole('combobox', {name: 'Анализатор'})).toHaveTextContent('СТД-3300')
})

test('СТД-500 проверяет подключённый прибор и передаёт один маршрут', async () => {
    open('5')
    await addSelectedRoute()
    const name = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
    expect(name).toHaveValue('Маршрут')
    await userEvent.clear(name)
    await userEvent.type(name, 'Обход насосов')
    expect(screen.queryByRole('combobox', {name: 'Маршрут для передачи'})).not.toBeInTheDocument()
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Проверить маршрут'})).toBeEnabled(),
    )
    await userEvent.click(screen.getByRole('button', {name: 'Проверить маршрут'}))
    expect(await screen.findByText('Маршрут проверен, анализатор подключён')).toBeVisible()
    expect(commands).not.toContain(apiMethods.std500ModelRouteUploadExecuteRequest)
    await send()
    expect(await screen.findByText('Маршрут загружен в анализатор.')).toBeVisible()
    expect(requests).toContainEqual({
        iface: apiIfaces.hub,
        method: apiMethods.std500ModelRouteUploadPrepareRequest,
        data: {uid: 12, measureRouteId: 8, routeName: 'Обход насосов'},
    })
    expect(commands.filter((method) => /std500ModelRouteUpload/.test(method))).toEqual([
        apiMethods.std500ModelRouteUploadPrepareRequest,
        apiMethods.std500ModelRouteUploadPrepareRequest,
        apiMethods.std500ModelRouteUploadExecuteRequest,
    ])
})

const isDeleteCommand = (method: string) =>
    method === apiMethods.std3300NormalRouteDeletePrepareRequest ||
    method === apiMethods.std3300NormalRouteDeleteExecuteRequest
const deleteCommands = () => commands.filter(isDeleteCommand)

async function selectRoutesToDelete() {
    deleteSupported = true
    open()
    const read = await screen.findByRole('button', {name: 'Маршрут из анализатора'})
    await waitFor(() => expect(read).toBeEnabled())
    await userEvent.click(read)
    const inventory = await screen.findByRole('table', {name: 'Маршруты в анализаторе'})
    const first = within(inventory).getByRole('checkbox', {name: 'Выбрать Обход прибора №2'})
    const second = within(inventory).getByRole('checkbox', {name: 'Выбрать Контрольный обход №5'})
    expect(
        within(inventory).getByRole('checkbox', {name: 'Выбрать Без контрольной суммы №7'}),
    ).toBeDisabled()
    expect(
        within(inventory).queryByRole('checkbox', {name: /ВНЕ МАРШРУТА|ДЛИННАЯ ВОЛНА|РАЗГОН/}),
    ).not.toBeInTheDocument()
    await userEvent.click(second)
    await userEvent.click(first)
    const remove = screen.getByRole('button', {name: 'Удалить выбранные маршруты'})
    await userEvent.click(remove)
    const confirm = screen.getByRole('dialog', {name: 'Удалить маршруты из анализатора?'})
    return {remove, confirm, first, second}
}

test('удаляет выбранные слоты СТД-3300 после общего подтверждения и передаёт точный arm', async () => {
    const {remove, confirm, first, second} = await selectRoutesToDelete()
    expect(within(confirm).getByText(/№2.*Обход прибора/)).toBeVisible()
    expect(within(confirm).getByText(/№5.*Контрольный обход/)).toBeVisible()
    expect(within(confirm).getByText(/измерения/)).toBeVisible()
    expect(deleteCommands()).toEqual([])
    await userEvent.click(within(confirm).getByRole('button', {name: 'Отмена'}))
    expect(first).toBeChecked()
    expect(second).toBeChecked()
    expect(deleteCommands()).toEqual([])

    await userEvent.click(remove)
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'Удалить'}))
    expect(await screen.findByText('Маршруты удалены из анализатора')).toBeVisible()
    expect(screen.queryByRole('table', {name: 'Маршруты в анализаторе'})).not.toBeInTheDocument()
    expect(requests.filter(({method}) => isDeleteCommand(method))).toEqual(
        [2, 5].flatMap((slot) => [
            {
                iface: apiIfaces.hub,
                method: apiMethods.std3300NormalRouteDeletePrepareRequest,
                data: {deviceKey: '123', sourceRouteNumber: slot},
            },
            {
                iface: apiIfaces.hub,
                method: apiMethods.std3300NormalRouteDeleteExecuteRequest,
                data: {
                    deviceKey: '123',
                    arm: deleteArm(slot),
                    expectedArmSha256: sha,
                    confirmation: 'DELETE_PREPARED_NORMAL_ROUTE',
                },
            },
        ]),
    )
})

test.each([
    {deviceId: 'другой прибор'},
    {sourceRouteNumber: 1},
    {routeInfoSemanticSha256: 'B'.repeat(64)},
])('пропускает задание, если подготовка не совпадает с каталогом: %j', async (changes) => {
    prepareDelete = async (slot) =>
        preparedDelete({
            ...deleteArm(slot),
            ...(slot === 2 ? changes : {}),
        })
    const {confirm} = await selectRoutesToDelete()
    const notify = vi.spyOn(toast, 'error')
    await userEvent.click(within(confirm).getByRole('button', {name: 'Удалить'}))
    await waitFor(() =>
        expect(notify).toHaveBeenCalledWith(
            'Удалены не все выбранные маршруты',
            expect.objectContaining({
                description: expect.stringContaining(
                    'Подготовленные данные не совпадают с выбранным маршрутом',
                ),
            }),
        ),
    )
    expect(deleteCommands()).toEqual([
        apiMethods.std3300NormalRouteDeletePrepareRequest,
        apiMethods.std3300NormalRouteDeletePrepareRequest,
        apiMethods.std3300NormalRouteDeleteExecuteRequest,
    ])
})

test.each(['таймаут', 'неподтверждённое чтение'])(
    'при неопределённом исходе удаления останавливает пакет: %s',
    async (failure) => {
        executeDelete = async (slot) => {
            if (failure === 'таймаут') throw new Error('Время ожидания истекло')
            return report({
                isSuccess: false,
                normalRouteDeleteExecution: {
                    isSuccess: false,
                    sourceRouteNumber: slot,
                    status: 'Ambiguous',
                    deleteCommandAttempted: true,
                    postDeleteExact: false,
                    problems: ['Память прибора не прочитана'],
                },
            })
        }
        const {confirm} = await selectRoutesToDelete()
        const warn = vi.spyOn(toast, 'warning')
        await userEvent.click(within(confirm).getByRole('button', {name: 'Удалить'}))
        await waitFor(() =>
            expect(warn).toHaveBeenCalledWith(
                'Результат удаления не определён',
                expect.objectContaining({
                    description: expect.stringContaining('Перечитайте список маршрутов'),
                }),
            ),
        )
        expect(deleteCommands()).toEqual([
            apiMethods.std3300NormalRouteDeletePrepareRequest,
            apiMethods.std3300NormalRouteDeleteExecuteRequest,
        ])
    },
)

test('переименование черновика не прерывает подтверждённое удаление из СТД-3300', async () => {
    let finish!: () => void
    prepareDelete = async (slot) => {
        if (slot === 5)
            await new Promise<void>((resolve) => {
                finish = resolve
            })
        return preparedDelete(deleteArm(slot))
    }
    const {confirm} = await selectRoutesToDelete()
    await userEvent.click(within(confirm).getByRole('button', {name: 'Удалить'}))
    await waitFor(() => expect(deleteCommands()).toHaveLength(3))
    await nameTask('Черновик')
    await act(async () => finish())
    expect(await screen.findByText('Маршруты удалены из анализатора')).toBeVisible()
    expect(deleteCommands()).toEqual(
        [2, 5].flatMap(() => [
            apiMethods.std3300NormalRouteDeletePrepareRequest,
            apiMethods.std3300NormalRouteDeleteExecuteRequest,
        ]),
    )
})

test('после ухода с вкладки во время подготовки команда удаления не отправляется', async () => {
    let finish!: () => void
    prepareDelete = (slot) =>
        new Promise((resolve) => {
            finish = () => resolve(preparedDelete(deleteArm(slot)))
        })
    const {confirm} = await selectRoutesToDelete()
    await userEvent.click(within(confirm).getByRole('button', {name: 'Удалить'}))
    await waitFor(() => expect(deleteCommands()).toHaveLength(1))
    await userEvent.click(screen.getByRole('tab', {name: 'Приём'}))
    await act(async () => finish())
    expect(deleteCommands()).toEqual([apiMethods.std3300NormalRouteDeletePrepareRequest])
})

test('смена сессии во время подготовки отменяет отправку удаления', async () => {
    let finish!: () => void
    prepareDelete = (slot) =>
        new Promise((resolve) => {
            finish = () => resolve(preparedDelete(deleteArm(slot)))
        })
    const {confirm} = await selectRoutesToDelete()
    await userEvent.click(within(confirm).getByRole('button', {name: 'Удалить'}))
    await waitFor(() => expect(deleteCommands()).toHaveLength(1))
    await act(async () => {
        useSessionStore.getState().setSession({
            user: {id: 2, login: 'other', name: 'Другой оператор'},
            token: 'other-token',
        })
        finish()
    })
    expect(deleteCommands()).toEqual([apiMethods.std3300NormalRouteDeletePrepareRequest])
    expect(screen.queryByRole('table', {name: 'Маршруты в анализаторе'})).not.toBeInTheDocument()
})

test('держит команды СТД-3300 над настройками и показывает каталог под всеми кнопками', async () => {
    deleteSupported = true
    open('type:18')

    const load = await screen.findByRole('button', {name: 'Загрузить .mrs'})
    const send = screen.getByRole('button', {name: 'Маршрут в анализатор'})
    const save = screen.getByRole('button', {name: 'Сохранить .mrs'})
    const read = screen.getByRole('button', {name: 'Маршрут из анализатора'})
    const before = (first: HTMLElement, second: HTMLElement) =>
        first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING

    expect(before(send, read)).toBeTruthy()
    expect(before(read, save)).toBeTruthy()
    expect(before(save, load)).toBeTruthy()
    expect(screen.queryByRole('table', {name: 'Маршруты в анализаторе'})).not.toBeInTheDocument()

    await waitFor(() => expect(read).toBeEnabled())
    await userEvent.click(read)
    const inventory = await screen.findByRole('table', {name: 'Маршруты в анализаторе'})
    const remove = screen.getByRole('button', {name: 'Удалить выбранные маршруты'})
    expect(before(read, save)).toBeTruthy()
    expect(before(load, remove)).toBeTruthy()
    expect(before(remove, inventory)).toBeTruthy()
})

test('сохраняет состав СТД-3300 в .mrs с точной ссылкой и загружает его с заменой после проверки', async () => {
    mrsRouteTypesAvailable = true
    const save = vi
        .fn<(request: {fileName: string; bytes: ArrayBuffer}) => Promise<boolean>>()
        .mockResolvedValue(true)
    const previousDesktop = window.desktop
    window.desktop = {
        getNatsServer: vi.fn<() => Promise<unknown>>(),
        getNatsAuth: vi.fn<() => Promise<unknown>>(),
        saveRouteTaskFile: save,
    }
    try {
        open()
        await addSelectedRoute()
        await nameTask('Обход')
        await userEvent.click(screen.getByRole('button', {name: 'Сохранить .mrs'}))
        await waitFor(() =>
            expect(save).toHaveBeenCalledWith(
                expect.objectContaining({fileName: 'Обход.mrs', bytes: expect.any(ArrayBuffer)}),
            ),
        )
        const {bytes} = save.mock.calls[0]![0]
        expect(new TextDecoder('windows-1251').decode(bytes)).toMatch(
            /^Обход;KP-01 - Насос<0 тип Основной>;/,
        )
        const input = screen.getByLabelText('Выбрать файл состава СТД-3300')
        await userEvent.click(screen.getByRole('button', {name: 'Загрузить .mrs'}))
        let dialog = screen.getByRole('dialog', {name: 'Заменить состав задания?'})
        await userEvent.click(within(dialog).getByRole('button', {name: 'Отмена'}))
        await waitFor(() =>
            expect(screen.getByRole('button', {name: 'Загрузить .mrs'})).toHaveFocus(),
        )
        expect(screen.getByRole('table', {name: 'Состав маршрута'})).toBeVisible()

        await nameTask('Черновик')
        await userEvent.click(screen.getByRole('button', {name: 'Загрузить .mrs'}))
        dialog = screen.getByRole('dialog', {name: 'Заменить состав задания?'})
        await userEvent.click(within(dialog).getByRole('button', {name: 'Выбрать файл'}))
        expect(screen.getByRole('textbox', {name: 'Название маршрута анализатора'})).toHaveValue(
            'Черновик',
        )
        const file = new File([bytes], 'Обход.mrs')
        Object.assign(file, {arrayBuffer: async () => bytes})
        await userEvent.upload(input, file)
        await waitFor(() =>
            expect(
                screen.getByRole('textbox', {name: 'Название маршрута анализатора'}),
            ).toHaveValue('Обход'),
        )
        expect(
            within(screen.getByRole('table', {name: 'Состав маршрута'})).getByRole('button', {
                name: 'Удалить из маршрута: Насос, Основной',
            }),
        ).toBeVisible()
    } finally {
        window.desktop = previousDesktop
    }
})

test('сохраняет черновик, если файл ссылается на отсутствующий маршрут', async () => {
    open()
    await addSelectedRoute()
    await nameTask('Текущий обход')
    const notify = vi.spyOn(toast, 'error')
    await userEvent.click(screen.getByRole('button', {name: 'Загрузить .mrs'}))
    await userEvent.click(screen.getByRole('button', {name: 'Выбрать файл'}))
    const {bytes} = encodeRouteTaskMrs({name: 'Из файла', routes: [{uid: 12, measureRouteId: 99}]})
    const file = new File([bytes], 'Другой.mrs')
    Object.assign(file, {arrayBuffer: async () => bytes.buffer})
    await userEvent.upload(screen.getByLabelText('Выбрать файл состава СТД-3300'), file)
    await waitFor(() =>
        expect(notify).toHaveBeenCalledWith(
            'Не удалось загрузить состав задания',
            expect.objectContaining({description: expect.stringContaining('99')}),
        ),
    )
    expect(screen.getByRole('textbox', {name: 'Название маршрута анализатора'})).toHaveValue(
        'Текущий обход',
    )
    expect(screen.getByRole('table', {name: 'Состав маршрута'})).toBeVisible()
})

async function openMrsFile(bytes: Uint8Array<ArrayBuffer>, name = 'Legacy.mrs') {
    const file = new File([bytes], name)
    Object.assign(file, {arrayBuffer: async () => bytes.buffer})
    await userEvent.click(await screen.findByRole('button', {name: 'Загрузить .mrs'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.upload(screen.getByLabelText('Выбрать файл состава СТД-3300'), file)
}

test('открывает Legacy .mrs по коду агрегата и единственному маршруту нужного типа', async () => {
    mrsRouteTypesAvailable = true
    open()
    await openMrsFile(new TextEncoder().encode('Inspection;KP-01 - Pump<0>;'))
    await waitFor(() =>
        expect(screen.getByRole('textbox', {name: 'Название маршрута анализатора'})).toHaveValue(
            'Inspection',
        ),
    )
    expect(
        within(screen.getByRole('table', {name: 'Состав маршрута'})).getAllByRole('row'),
    ).toHaveLength(2)
})

test('проверяет Legacy .mrs по свежему каталогу и сохраняет имя при неоднозначности', async () => {
    mrsRouteTypesAvailable = true
    open()
    const add = await screen.findByRole('button', {name: 'Добавить маршрут'})
    await waitFor(() => expect(add).toBeEnabled())
    multiple3300Routes = true
    const notify = vi.spyOn(toast, 'error')
    await openMrsFile(new TextEncoder().encode('Inspection;KP-01 - Pump<0>;'))
    await waitFor(() =>
        expect(notify).toHaveBeenCalledWith(
            'Не удалось загрузить состав задания',
            expect.objectContaining({
                description: expect.stringContaining('несколькими вариантами'),
            }),
        ),
    )
    expect(screen.getByRole('textbox', {name: 'Название маршрута анализатора'})).toHaveValue(
        'Маршрут',
    )
})

test('восстанавливает разные варианты одного типа по точным идентификаторам и сохраняет порядок', async () => {
    mrsRouteTypesAvailable = true
    multiple3300Routes = true
    open()
    const {bytes} = encodeRouteTaskMrs({
        name: 'Порядок обхода',
        routes: [
            {uid: 12, unitCode: 'KP-01', measureRouteId: 9},
            {uid: 12, unitCode: 'KP-01', measureRouteId: 8},
        ],
    })
    await openMrsFile(bytes, 'Порядок обхода.mrs')
    const table = await screen.findByRole('table', {name: 'Состав маршрута'})
    expect(
        within(table)
            .getAllByRole('button', {name: /Удалить из маршрута/})
            .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Удалить из маршрута: Насос, Контрольный', 'Удалить из маршрута: Насос, Основной'])
})

test('блокирует обмен, пока файл .mrs сверяется с рабочей базой', async () => {
    open()
    await addSelectedRoute()
    await nameTask('Текущий обход')
    const send = screen.getByRole('button', {name: 'Маршрут в анализатор'})
    const read = screen.getByRole('button', {name: 'Маршрут из анализатора'})
    await waitFor(() => expect(send).toBeEnabled())
    expect(read).toBeEnabled()

    let finish = () => {}
    beforeMrsRouteRead = new Promise((resolve) => {
        finish = resolve
    })
    await userEvent.click(screen.getByRole('button', {name: 'Загрузить .mrs'}))
    await userEvent.click(screen.getByRole('button', {name: 'Выбрать файл'}))
    const {bytes} = encodeRouteTaskMrs({
        name: 'Новый обход',
        routes: [{uid: 12, measureRouteId: 8}],
    })
    const file = new File([bytes], 'Новый обход.mrs')
    Object.assign(file, {arrayBuffer: async () => bytes.buffer})
    try {
        await userEvent.upload(screen.getByLabelText('Выбрать файл состава СТД-3300'), file)
        await waitFor(() => expect(send).toBeDisabled())
        expect(read).toBeDisabled()
        expect(screen.getByRole('textbox', {name: 'Название маршрута анализатора'})).toHaveValue(
            'Текущий обход',
        )
    } finally {
        finish()
    }
    await waitFor(() => expect(send).toBeEnabled())
    expect(screen.getByRole('textbox', {name: 'Название маршрута анализатора'})).toHaveValue(
        'Новый обход',
    )
})

test.each(['несколько вариантов', 'каталог недоступен'])(
    'сохраняет точный .mrs без неподтверждённых строк Legacy — %s',
    async (reason) => {
        mrsRouteTypesAvailable = true
        const save = vi
            .fn<(request: {fileName: string; bytes: ArrayBuffer}) => Promise<boolean>>()
            .mockResolvedValue(true)
        const previousDesktop = window.desktop
        window.desktop = {
            getNatsServer: vi.fn<() => Promise<unknown>>(),
            getNatsAuth: vi.fn<() => Promise<unknown>>(),
            saveRouteTaskFile: save,
        }
        try {
            open()
            await addSelectedRoute()
            await nameTask('Обход')
            multiple3300Routes = reason === 'несколько вариантов'
            mrsRoutesUnavailable = reason === 'каталог недоступен'
            await userEvent.click(screen.getByRole('button', {name: 'Сохранить .mrs'}))
            await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
            const data = new Uint8Array(save.mock.calls[0]![0].bytes)
            expect(new TextDecoder('windows-1251').decode(data)).toMatch(/^Маршрут;,DIEZRE-MRS\/1:/)
            expect(decodeRouteTaskMrs(data)).toMatchObject({
                format: 'diezre',
                name: 'Обход',
                routes: [{uid: 12, measureRouteId: 8}],
            })
        } finally {
            window.desktop = previousDesktop
        }
    },
)

const mrsDeviceCases = [
    {label: 'СТД-500', device: '5'},
    {label: 'СТД-510', device: 'type%3A22'},
] as const

function legacyDeviceTaskFile() {
    // «Обход насосов;т:У1-VN-02 - Вентилятор<1 тип Специальный>;KP-01 - Насос<0 тип Основной>;»
    const bytes = Uint8Array.from(
        Buffer.from(
            'cee1f5eee420ede0f1eef1eee23bf23ad3312d564e2d3032202d20c2e5edf2e8ebfff2eef03c3120f2e8ef20d1efe5f6e8e0ebfcedfbe93e3b4b502d3031202d20cde0f1eef13c3020f2e8ef20cef1edeee2edeee93e3b',
            'hex',
        ),
    )
    return createDeviceTaskFile(bytes, 'Legacy.mrs')
}

function createDeviceTaskFile(bytes: Uint8Array<ArrayBuffer>, name: string) {
    return Object.assign(new File([bytes], name), {arrayBuffer: async () => bytes.buffer})
}

function displayedMrsEntries() {
    return within(screen.getByRole('table', {name: 'Состав маршрута'}))
        .getAllByRole('button', {name: /Удалить из маршрута/})
        .map((button) => button.getAttribute('aria-label'))
}

test.each(mrsDeviceCases)(
    '$label открывает Legacy и повторно открывает сохранённый .mrs',
    async ({label, device}) => {
        mrsRouteTypesAvailable = true
        mrsSecondAggregate = 'unique'
        const save = vi
            .fn<(request: {fileName: string; bytes: ArrayBuffer}) => Promise<boolean>>()
            .mockResolvedValue(true)
        const previousDesktop = window.desktop
        window.desktop = {
            getNatsServer: vi.fn<() => Promise<unknown>>(),
            getNatsAuth: vi.fn<() => Promise<unknown>>(),
            saveRouteTaskFile: save,
        }
        try {
            open(device)
            const user = userEvent.setup()
            const openFile = await screen.findByRole('button', {name: 'Загрузить .mrs'})
            const saveFile = screen.getByRole('button', {name: 'Сохранить .mrs'})
            const input = screen.getByLabelText('Выбрать файл состава ' + label)
            const name = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
            const sendToDevice = screen.getByRole('button', {name: 'Маршрут в анализатор'})
            expect(saveFile).toBeDisabled()
            await user.click(openFile)
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
            await user.upload(input, legacyDeviceTaskFile())

            const entries = [
                'Удалить из маршрута: Вентилятор, Контрольный',
                'Удалить из маршрута: Насос, Основной',
            ]
            await waitFor(() => expect(name).toHaveValue('Обход насосов'))
            expect(displayedMrsEntries()).toEqual(entries)
            const isStd500 = label === 'СТД-500'
            expect(requests).toContainEqual({
                iface: isStd500 ? apiIfaces.diaes : apiIfaces.hub,
                method: apiMethods.getMeasureRoutes,
                data: {
                    uid: 13,
                    routeContractVersion: 5,
                    ...(isStd500 ? {} : {targetDeviceTypeCode: 22}),
                },
            })
            expect(sendToDevice).toHaveProperty('disabled', isStd500)
            expect(
                screen.queryByRole('button', {name: 'Проверить маршрут'})?.matches(':disabled') ??
                    false,
            ).toBe(isStd500)

            await user.click(saveFile)
            await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
            const {fileName, bytes} = save.mock.calls[0]![0]
            expect(fileName).toBe('Обход насосов.mrs')
            expect(new TextDecoder('windows-1251').decode(bytes)).toMatch(
                /^Обход насосов;VN-02 - Вентилятор<1 тип Специальный>;KP-01 - Насос<0 тип Основной>;/,
            )
            expect(decodeRouteTaskMrs(new Uint8Array(bytes))).toEqual({
                format: 'diezre',
                name: 'Обход насосов',
                legacyRoutes: [
                    {unitCode: 'VN-02', type: 1},
                    {unitCode: 'KP-01', type: 0},
                ],
                routes: [
                    {uid: 13, unitCode: 'VN-02', measureRouteId: 19},
                    {uid: 12, unitCode: 'KP-01', measureRouteId: 8},
                ],
            })

            await nameTask('Черновик')
            await user.click(screen.getByRole('button', {name: entries[0]}))
            await user.click(openFile)
            await user.click(
                within(screen.getByRole('dialog')).getByRole('button', {name: 'Отмена'}),
            )
            expect(name).toHaveValue('Черновик')
            expect(displayedMrsEntries()).toEqual([entries[1]])
            await waitFor(() => expect(sendToDevice).toBeEnabled())

            await user.click(openFile)
            await user.click(screen.getByRole('button', {name: 'Выбрать файл'}))
            expect(displayedMrsEntries()).toEqual([entries[1]])
            await user.upload(input, createDeviceTaskFile(new Uint8Array(bytes), fileName))
            await waitFor(() => expect(name).toHaveValue('Обход насосов'))
            expect(displayedMrsEntries()).toEqual(entries)
            expect(commands).not.toContain(apiMethods.std500ModelRouteUploadPrepareRequest)
            expect(commands).not.toContain(apiMethods.std500ModelRouteUploadExecuteRequest)
            expect(commands).not.toContain(apiMethods.std510ModelRouteUploadPrepareRequest)
            expect(commands).not.toContain(apiMethods.std510ModelRouteUploadExecuteRequest)
        } finally {
            window.desktop = previousDesktop
        }
    },
)

test.each(mrsDeviceCases)(
    '$label сохраняет состав при повреждённом или неоднозначном .mrs',
    async ({label, device}) => {
        mrsRouteTypesAvailable = true
        mrsSecondAggregate = 'ambiguous'
        open(device)
        await addSelectedRoute()
        await nameTask('Текущий состав')
        const notify = vi.spyOn(toast, 'error')
        const openFile = screen.getByRole('button', {name: 'Загрузить .mrs'})
        const input = screen.getByLabelText('Выбрать файл состава ' + label)
        const {bytes} = encodeRouteTaskMrs(
            {name: 'Из файла', routes: [{uid: 13, unitCode: 'VN-02', measureRouteId: 19}]},
            ['VN-02 - Вентилятор<1 тип Специальный>'],
        )
        bytes[bytes.indexOf(0x3c) + 1] = 0x30

        for (const [file, description] of [
            [
                createDeviceTaskFile(new TextEncoder().encode('Повреждён'), 'Ошибка.mrs'),
                'Некорректный файл',
            ],
            [legacyDeviceTaskFile(), 'несколькими вариантами'],
            [
                createDeviceTaskFile(bytes, 'Другой тип.mrs'),
                'Части состава .mrs противоречат друг другу',
            ],
        ] as const) {
            await userEvent.click(openFile)
            await userEvent.click(screen.getByRole('button', {name: 'Выбрать файл'}))
            await userEvent.upload(input, file)
            await waitFor(() =>
                expect(notify).toHaveBeenCalledWith(
                    'Не удалось загрузить состав задания',
                    expect.objectContaining({description: expect.stringContaining(description)}),
                ),
            )
            expect(
                screen.getByRole('textbox', {name: 'Название маршрута анализатора'}),
            ).toHaveValue('Текущий состав')
            expect(displayedMrsEntries()).toEqual(['Удалить из маршрута: Насос, Основной'])
        }
    },
)
