import {act, cleanup, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {StrictMode, useEffect, useState} from 'react'
import {createMemoryRouter, RouterProvider, useNavigate, useSearchParams} from 'react-router'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {useSessionStore} from '@/entities/session'
import {ActiveAnalyzerProvider, useActiveAnalyzer} from '@/features/active-analyzer'
import {
    apiIfaces,
    apiMethods,
    diezApi,
    queryClient,
    queryKeys,
    standardRouteMethods,
} from '@/shared/api'

import {useRouteNavigation} from '../hooks/useRouteProtection'
import type {Std3300Creation} from '../model/creation'
import type {LegacyCreationContext} from '../model/legacy-creation'
import type {JsonObject} from '../model/types'
import {RouteCreation} from '../ui/RouteCreation'
import {wireRoute} from './fixtures'
import {unitWithNumbers} from './fulcrum-fixture'
import {serverPreviewResponse} from './server-preview-fixture'

const types = [
    {id: 17, name: 'Основной'},
    {id: 18, name: 'Специальный'},
    {id: 19, name: 'СКЗ'},
]
const selections = {
    STD500: {id: '501', modelId: 7, name: 'Стенд СТД-500', model: 'СТД-500', family: 'STD500'},
    STD3300: {id: '502', modelId: 35, name: 'Стенд СТД-3300', model: 'СТД-3300', family: 'STD3300'},
    STD510: {id: '503', modelId: 10, name: 'Стенд СТД-510', model: 'СТД-510', family: 'STD510'},
    FALCON: {id: '504', modelId: 13, name: 'Стенд Falcon', model: 'Falcon', family: 'FALCON'},
}
type Family = keyof typeof selections
let initial: Family | null
let useTypeCatalog: boolean
let models: unknown[]
let registry: unknown[]
let numbers: number[]
let stored: unknown[]
let capabilitySupported: boolean
let registryFails: boolean
let timeoutWrite: boolean
let invalidReadback: boolean
let differentItemIds: boolean
let conflictingKind: boolean
let previewChange: 'missing' | 'extra' | 'mode' | 'empty' | null
let unitDelay: Promise<void> | undefined
let generationDelay: Promise<void> | undefined
let routeDelay: Promise<void> | undefined
let deferredReadAt: number
let routeReads: number
const writes: JsonObject[] = []
const generated: JsonObject[] = []
const manual = vi.fn<(context: LegacyCreationContext) => void>()
const routers: ReturnType<typeof createMemoryRouter>[] = []

function Harness() {
    const [, select] = useActiveAnalyzer()
    const [params] = useSearchParams()
    const navigate = useNavigate()
    const navigation = useRouteNavigation()
    const uid = Number(params.get('uid') ?? 12)
    const [selectedUid, setSelectedUid] = useState<number>()
    useEffect(() => {
        const device = initial ? selections[initial] : null
        const code = initial === 'FALCON' ? 16 : initial === 'STD510' ? 22 : undefined
        select(
            device && code && useTypeCatalog
                ? {...device, id: `type:${code}`, deviceTypeCode: code}
                : device,
        )
    }, [select])
    return (
        <>
            {Object.entries(selections).map(([family, analyzer]) => (
                <button key={family} onClick={() => select(analyzer)}>
                    Выбрать {family}
                </button>
            ))}
            <button onClick={() => setSelectedUid(13)}>Выбрать агрегат 13</button>
            <RouteCreation
                uid={selectedUid ?? uid}
                types={types}
                navigation={navigation}
                close={(id) => void navigate(id ? `/editor/${id}` : '/list')}
                onManualCreation={manual}
            />
        </>
    )
}

beforeEach(() => {
    queryClient.clear()
    initial = 'STD500'
    useTypeCatalog = false
    models = [
        {id: 8, name: 'СТД-500'},
        {id: 7, name: 'СТД-500'},
        {id: 35, name: 'СТД-3300'},
        {id: 10, name: 'СТД-510'},
        {id: 13, name: 'Falcon'},
    ]
    registry = Object.values(selections).map((device) => ({
        id: Number(device.id),
        name: device.name,
        model_id: device.modelId,
        physical_model: device.model,
        device_type: device.family,
    }))
    numbers = [1, 3]
    stored = []
    capabilitySupported = true
    registryFails = false
    timeoutWrite = false
    invalidReadback = false
    differentItemIds = false
    conflictingKind = false
    previewChange = null
    unitDelay = undefined
    generationDelay = undefined
    routeDelay = undefined
    deferredReadAt = -1
    routeReads = 0
    writes.length = 0
    generated.length = 0
    manual.mockReset()
    useSessionStore
        .getState()
        .setSession({user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'})
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getDevices) {
            if (registryFails) throw new Error('Реестр недоступен')
            if ((request.data as JsonObject | undefined)?.scope === 'types')
                return parse([
                    {
                        deviceTypeCode: 16,
                        deviceType: 'FALCON',
                        displayName: 'Falcon',
                        runtimeModelId: null,
                    },
                    {
                        deviceTypeCode: 22,
                        deviceType: 'STD510',
                        displayName: 'СТД-510',
                        runtimeModelId: null,
                    },
                ])
            return parse(registry)
        }
        if (request.method === apiMethods.getList && request.iface === apiIfaces.unit) {
            await unitDelay
            const uid = Number(/\d+/.exec(request.where ?? '')?.[0] ?? 12)
            return parse([{...unitWithNumbers(uid, numbers), unitid: '2', name: 'Насос'}])
        }
        if (request.method === apiMethods.getList)
            return parse(
                request.iface === apiIfaces.deviceModel
                    ? models
                    : request.iface === apiIfaces.catalog
                      ? [{id: 3, type: 'route'}]
                      : types.map((type) => ({...type, catalog_id: 3})),
            )
        if (request.method === apiMethods.getMeasureRoutes) {
            routeReads += 1
            if (routeReads === deferredReadAt) await routeDelay
            return parse(stored)
        }
        if (request.method === apiMethods.getStd3300FrontendCapabilities)
            return parse({
                frontendApiContractVersion: 2,
                newRouteSynthesisSupported: capabilitySupported,
                methods: {routeSave: apiMethods.putMeasureRoute},
            })
        if (request.method === apiMethods.putMeasureRoute) {
            writes.push(request.data as JsonObject)
            const data = request.data as {
                measureRoute: {
                    name: string
                    routeTypeId: number
                    deviceExtension: {
                        config: Std3300Creation['config']
                        synthesis: Pick<Std3300Creation, 'template' | 'groups'>
                    }
                }
            }
            const route = data.measureRoute
            const {template, groups} = route.deviceExtension.synthesis
            const profiles = {
                standard: [
                    [1000, 16384],
                    [16000, 65536],
                ],
                special: [[2000, 32768]],
                rms: [[1000, 16384]],
            }
            const items = groups
                .flatMap((group) =>
                    profiles[template].map(([upperFreq, size]) => ({group, upperFreq, size})),
                )
                .map(({group, upperFreq, size}, index) => ({
                    id: 81 + index,
                    enabled: true,
                    sortOrder: index,
                    tagAddr: String(index),
                    measurementConfig: {
                        [template]: {
                            ...group,
                            upperFreq,
                            size,
                            inputKind: 'Signal',
                            mode: 'Ordinary',
                            units: 'Accel',
                            scale: 'Linear',
                            avgCount: 0,
                            filterFreq: 5,
                            input: 'PlugAndPlay',
                            deviceType: 'STD3300',
                            unitChannelNo: null,
                            signalValueType: 'Rms',
                            synchronization: 'Free',
                            warnLimit: 20,
                            alarmLimit: 40,
                        },
                    },
                }))
            stored = [
                {
                    ...wireRoute,
                    ...route,
                    id: 8,
                    targetDeviceTypeCode: 18,
                    deviceExtension: {
                        kind: 'STD3300',
                        contractVersion: 1,
                        config: route.deviceExtension.config,
                    },
                    items: invalidReadback ? items.slice(1) : items,
                },
            ]
            if (timeoutWrite) throw new Error('TIMEOUT')
            return parse({
                routeContractVersion: 5,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: items.length,
                routeIdMap: {'-1': 8},
                itemIdMap: Object.fromEntries(items.map((item, index) => [-index - 1, item.id])),
            })
        }
        if (request.method === apiMethods.getStd500FrontendCapabilities)
            return parse({
                frontendApiContractVersion: 1,
                routeContractVersion: 5,
                saveUploadsToDevice: false,
                serverAssignedAggregateIdentitySupported: capabilitySupported,
                routeSaveSupported: true,
                routeEditorMutationSupported: true,
                methods: {
                    routeSave: apiMethods.std500RouteSaveRequest,
                    routeEditorMutation: apiMethods.std500RouteEditorMutationRequest,
                },
                editorCapabilities: {
                    routeKinds: [
                        ...(conflictingKind
                            ? [
                                  {
                                      kind: 'SPECIAL',
                                      routeTypeId: 17,
                                      roundedDirections: ['Vert', 'Horz', 'Axial'],
                                  },
                              ]
                            : []),
                        {kind: 'MAIN', routeTypeId: 17, roundedDirections: ['Vert', 'Horz']},
                        {
                            kind: 'SPECIAL',
                            routeTypeId: 18,
                            roundedDirections: ['Vert', 'Horz', 'Axial'],
                        },
                        {kind: 'RMS', routeTypeId: 19, roundedDirections: []},
                    ],
                    directions: ['Vert', 'Horz', 'Axial'],
                    modes: ['Ordinary', 'Rounded'],
                },
            })
        if (request.method === apiMethods.std500RouteEditorMutationRequest) {
            const data = request.data as {
                measureRoute: JsonObject
                mutation: {fulcrumNumbers: number[]; routeKind: string}
            }
            generated.push(request.data as JsonObject)
            await generationDelay
            const response = serverPreviewResponse(data.measureRoute, data.mutation.fulcrumNumbers)
            if (data.mutation.routeKind === 'SPECIAL') {
                response.measureRoute.items = data.mutation.fulcrumNumbers.flatMap((fulcrumNo) => {
                    const group = response.measureRoute.items.filter(
                        (item) => item.measurementConfig.standard.fulcrumNo === fulcrumNo,
                    )
                    const axial = group.find(
                        (item) => item.measurementConfig.standard.direction === 'Axial',
                    )!
                    return [
                        ...group,
                        {
                            ...axial,
                            tagAddr: axial.tagAddr.replace('Ordinary', 'Rounded'),
                            measurementConfig: {
                                standard: {
                                    ...axial.measurementConfig.standard,
                                    mode: 'Rounded',
                                    legacyModeField: 2,
                                },
                            },
                        },
                    ]
                })
            }
            if (data.mutation.routeKind === 'RMS')
                response.measureRoute.items = response.measureRoute.items.filter(
                    (item) => item.measurementConfig.standard.mode === 'Ordinary',
                )
            response.measureRoute.items = response.measureRoute.items.map((item, index) => ({
                ...item,
                id: -index - 1,
                sortOrder: index,
            }))
            if (previewChange === 'empty') response.measureRoute.items = []
            if (previewChange === 'missing')
                response.measureRoute.items = response.measureRoute.items.filter(
                    ({measurementConfig: {standard}}) =>
                        standard.fulcrumNo !== 3 || standard.direction !== 'Vert',
                )
            if (previewChange === 'mode') response.measureRoute.items.splice(1, 1)
            if (previewChange === 'extra')
                response.measureRoute.items[0]!.measurementConfig.standard.fulcrumNo = 9
            return parse(response)
        }
        if (request.method === apiMethods.std500RouteSaveRequest) {
            writes.push(request.data as JsonObject)
            const {measureRoute} = request.data as {measureRoute: typeof wireRoute}
            const items = measureRoute.items.map((item, index) => ({...item, id: 80 + index}))
            stored = [
                {
                    ...measureRoute,
                    name: invalidReadback ? 'Изменено сервером' : measureRoute.name,
                    id: 8,
                    routeContractVersion: 5,
                    items: differentItemIds
                        ? items.map((item) => ({...item, id: item.id + 100}))
                        : items,
                },
            ]
            if (timeoutWrite) throw new Error('TIMEOUT')
            return parse({
                isSuccess: true,
                routeContractVersion: 1,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: items.length,
                routeIdMap: {'-1': 8},
                itemIdMap: Object.fromEntries(
                    measureRoute.items.map((item, index) => [item.id, items[index]!.id]),
                ),
                deviceWritePerformed: false,
                saveIsUpload: false,
            })
        }
        if (
            request.method === apiMethods.saveEmptyMeasureRouteHeader ||
            request.method === apiMethods.putMeasureRoute
        ) {
            writes.push(request.data as JsonObject)
            throw new Error('Неподдержанное создание не должно отправляться')
        }
        throw new Error(`Неожиданный метод: ${request.method}`)
    })
})

afterEach(() => {
    cleanup()
    for (const router of routers) router.dispose()
    routers.length = 0
    queryClient.clear()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

function open() {
    const router = createMemoryRouter(
        [
            {path: '/new', element: <Harness />},
            {path: '/editor/:id', element: <h1>Редактор маршрута</h1>},
            {path: '/list', element: <h1>Список маршрутов</h1>},
        ],
        {initialEntries: ['/new']},
    )
    routers.push(router)
    render(
        <StrictMode>
            <AppProviders>
                <ActiveAnalyzerProvider>
                    <RouterProvider router={router} />
                </ActiveAnalyzerProvider>
            </AppProviders>
        </StrictMode>,
    )
    return router
}
async function confirmation() {
    const user = userEvent.setup()
    const button = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    return {user, dialog: await screen.findByRole('dialog', {name: /отсутствует. Создать/})}
}

function mockManualStandard(
    outcome: 'success' | 'refused' | 'timeout' | 'invalid-config' = 'success',
) {
    useTypeCatalog = true
    const family = initial === 'STD510' ? 'STD510' : 'FALCON'
    const code = family === 'STD510' ? 22 : 16
    const methods = standardRouteMethods[family]
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    const items = wireRoute.items.map((item) => ({
        ...item,
        measurementConfig: {standard: {...item.measurementConfig.standard, deviceType: family}},
    }))
    request.mockImplementation((command, parse, options) => {
        if (command.method === apiMethods.saveEmptyMeasureRouteHeader) {
            const {measureRoute} = command.data as {measureRoute: typeof wireRoute}
            stored = [{...wireRoute, ...measureRoute, id: 8, items: []}]
            return Promise.resolve(
                parse({
                    routeContractVersion: 5,
                    targetDeviceTypeCode: code,
                    persistedMeasureRouteId: 8,
                    measureRoutesSaved: 1,
                    measureRouteItemsSaved: 0,
                    saveIsUpload: false,
                    routeIdMap: {'-1': 8},
                }),
            )
        }
        if (command.method === methods.preview) {
            const input = command.data as JsonObject
            if (input.measureRouteId === undefined) {
                if (outcome === 'invalid-config')
                    return Promise.reject(Error('Проверьте конфигурацию агрегата'))
                return Promise.resolve(
                    parse({...input, targetDeviceTypeCode: code, readOnly: true, items}),
                )
            }
            if (outcome === 'refused') return Promise.reject(Error('Генерация отклонена'))
            return Promise.resolve(
                parse({
                    ...(command.data as JsonObject),
                    readOnly: true,
                    sourceItemCount: 0,
                    sourceSemanticSha256: 'A'.repeat(64),
                    planSemanticSha256: 'B'.repeat(64),
                    items,
                    plannedMeasureRoute: {
                        ...(stored[0] as JsonObject),
                        items: items.map((item) => ({...item, id: -1})),
                    },
                }),
            )
        }
        if (command.method === methods.apply) {
            stored = [{...(stored[0] as JsonObject), items}]
            if (outcome === 'timeout') return Promise.reject(Error('TIMEOUT'))
            return Promise.resolve(parse({success: true, exactReadback: true, measureRouteId: 8}))
        }
        return fallback(command, parse, options)
    })
    return () =>
        request.mock.calls.flatMap(([command]) =>
            [apiMethods.saveEmptyMeasureRouteHeader, methods.preview, methods.apply].some(
                (method) => method === command.method,
            )
                ? [command]
                : [],
        )
}

test.each(
    (['STD510', 'FALCON'] as const).flatMap((family) => [
        {family, label: 'Основной', id: 17, kind: 'MAIN'},
        {family, label: 'Специальный', id: 18, kind: 'SPECIAL'},
        {family, label: 'СКЗ', id: 19, kind: 'RMS'},
    ]),
)(
    '$family: кнопка создаёт стандарт $label за одно подтверждение',
    async ({family, label, id, kind}) => {
        initial = family
        const calls = mockManualStandard()
        const router = open()
        const user = userEvent.setup()
        await user.click(await screen.findByRole('combobox', {name: 'Вид маршрута'}))
        await user.click(screen.getByRole('option', {name: label}))
        const {dialog} = await confirmation()
        expect(calls()).toEqual([])
        await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
        await screen.findByRole('heading', {name: 'Редактор маршрута'})
        expect(router.state.location.pathname).toBe('/editor/8')
        expect(calls()).toMatchObject([
            {method: standardRouteMethods[family].preview, data: {uid: 12, routeKind: kind}},
            {
                method: apiMethods.saveEmptyMeasureRouteHeader,
                data: {measureRoute: {routeTypeId: id}},
            },
            {
                method: standardRouteMethods[family].preview,
                data: {measureRouteId: 8, routeKind: kind},
            },
            {
                method: standardRouteMethods[family].apply,
                data: {measureRouteId: 8, routeKind: kind},
            },
        ])
        expect(queryClient.getQueryData(queryKeys.routesEditor.list(12, false))).toMatchObject([
            {id: 8, items: [{id: 81}]},
        ])
    },
)

test.each(['refused', 'timeout'] as const)(
    'Falcon: после сбоя %s доступен созданный маршрут без повторной записи',
    async (outcome) => {
        initial = 'FALCON'
        const calls = mockManualStandard(outcome)
        const router = open()
        const {user, dialog} = await confirmation()
        await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
        const existing = await screen.findByRole('button', {name: 'Открыть существующий маршрут'})
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
        expect(router.state.location.pathname).toBe('/new')
        await user.click(existing)
        expect(router.state.location.pathname).toBe('/editor/8')
        expect(calls()).toHaveLength(outcome === 'timeout' ? 4 : 3)
        expect(
            queryClient.getQueryData<{phase: string}>(
                queryKeys.routesEditor.standardRecovery(12, 8),
            )?.phase,
        ).toBe(outcome === 'timeout' ? 'verify' : undefined)
    },
)

test('Falcon: ошибка конфигурации при генерации не оставляет пустой маршрут', async () => {
    initial = 'FALCON'
    const calls = mockManualStandard('invalid-config')
    open()
    const {user, dialog} = await confirmation()
    await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
    expect(await screen.findAllByText('Проверьте конфигурацию агрегата')).not.toHaveLength(0)
    expect(calls()).toHaveLength(1)
    expect(stored).toEqual([])
})

test('подтверждённый Основной 17 выбирает MAIN даже при предшествующей строке SPECIAL 17', async () => {
    conflictingKind = true
    open()
    const {user, dialog} = await confirmation()
    await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
    await screen.findByRole('heading', {name: 'Редактор маршрута'})
    expect(generated).toMatchObject([{mutation: {routeKind: 'MAIN'}}])
    expect(writes).toHaveLength(1)
})

test.each(['missing', 'extra', 'mode', 'empty'] as const)(
    'отклоняет расхождение состава генератора до записи: %s',
    async (change) => {
        previewChange = change
        const router = open()
        const {user, dialog} = await confirmation()
        await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
        await waitFor(() => expect(generated).toHaveLength(1))
        await waitFor(() =>
            expect(screen.queryByText('Создание и проверка…')).not.toBeInTheDocument(),
        )
        expect(writes).toHaveLength(0)
        expect(router.state.location.pathname).toBe('/new')
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeEnabled()
    },
)

test('проверка результата создания отвергает другие постоянные ID функций из полной карты', async () => {
    differentItemIds = true
    const router = open()
    const {user, dialog} = await confirmation()
    await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
    const verify = await screen.findByRole('button', {name: 'Проверить результат создания'})
    await user.click(verify)
    expect(router.state.location.pathname).toBe('/new')
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(await screen.findAllByText(/Не удалось однозначно найти/)).not.toHaveLength(0)
    expect(writes).toHaveLength(1)
})
function deferred() {
    let resolve!: () => void
    const promise = new Promise<void>((done) => {
        resolve = done
    })
    return {promise, resolve}
}

test('обычное создание Legacy не показывает ручные поля модели и состава', async () => {
    open()
    const {user, dialog} = await confirmation()
    for (const label of [
        'Модель прибора',
        'Название нового маршрута',
        'Номера опор',
        'Задействовано входов прибора',
        'Чувствительность входа 1',
        'Чувствительность входа 2',
    ])
        expect(screen.queryByLabelText(label)).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.getByText('Агрегат: 2 -Насос')).toBeVisible()
    expect(screen.getByText('Выбранный прибор: Стенд СТД-500')).toBeVisible()
    await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
    expect(writes).toHaveLength(0)
    expect(generated).toHaveLength(0)
}, 15_000)

test.each([
    ['Основной', 'MAIN', 10],
    ['Специальный', 'SPECIAL', 12],
    ['СКЗ', 'RMS', 6],
] as const)(
    'после подтверждения создаёт %s из конфигурации и открывает постоянный ID',
    async (label, kind, count) => {
        const router = open()
        const user = userEvent.setup()
        await user.click(await screen.findByRole('combobox', {name: 'Вид маршрута'}))
        await user.click(screen.getByRole('option', {name: label}))
        const {dialog} = await confirmation()
        expect(generated).toHaveLength(0)
        await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
        expect(await screen.findByRole('heading', {name: 'Редактор маршрута'})).toBeVisible()
        expect(router.state.location.pathname).toBe('/editor/8')
        expect(generated).toHaveLength(1)
        expect(generated[0]).toMatchObject({
            measureRoute: {uid: 12, name: '2 -Насос', targetDeviceTypeCode: 21},
            mutation: {action: 'replace-standard-route', routeKind: kind, fulcrumNumbers: [1, 3]},
        })
        expect(writes).toHaveLength(1)
        const items = (writes[0]!.measureRoute as JsonObject).items as JsonObject[]
        expect(items).toHaveLength(count)
        expect([
            ...new Set(
                items.map(
                    (item) => (item.measurementConfig as {standard: JsonObject}).standard.direction,
                ),
            ),
        ]).toEqual(['Horz', 'Vert', 'Axial'])
        expect(routeReads).toBeGreaterThanOrEqual(4)
    },
    15_000,
)

test.each([
    ['STD510', /Для создания маршрута СТД-510 выберите тип прибора/],
    ['FALCON', /Для создания маршрута Falcon выберите тип прибора/],
] as const)('%s объясняет ограничение до генерации и записи', async (family, message) => {
    initial = family
    open()
    expect(await screen.findByText(message)).toBeVisible()
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(screen.queryByRole('button', {name: 'Добавить опору'})).not.toBeInTheDocument()
    expect(generated).toHaveLength(0)
    expect(writes).toHaveLength(0)
})

test('без выбранного прибора не угадывает СТД-500', async () => {
    initial = null
    open()
    expect(await screen.findByText('Выберите анализатор в разделе «Приём данных».')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(generated).toHaveLength(0)
    expect(writes).toHaveLength(0)
})

test.each(['catalog', 'registry', 'removed', 'capabilities'] as const)(
    'ошибка источника %s не подменяет выбранную модель',
    async (failure) => {
        if (failure === 'catalog') models = [{id: 8, name: 'СТД-500'}]
        if (failure === 'registry') registryFails = true
        if (failure === 'removed') registry = []
        if (failure === 'capabilities') capabilitySupported = false
        open()
        const expected =
            failure === 'catalog'
                ? /Не удалось однозначно найти модель выбранного анализатора/
                : failure === 'registry'
                  ? /Не удалось проверить выбранный прибор/
                  : failure === 'removed'
                    ? /Выбранный прибор отсутствует/
                    : 'Создание стандартного маршрута СТД-500 пока недоступно.'
        expect(await screen.findByText(expected)).toBeVisible()
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
        expect(generated).toHaveLength(0)
        expect(writes).toHaveLength(0)
    },
)

test('повторяет подтверждение, если конфигурация изменилась после показа вопроса', async () => {
    open()
    const {user, dialog} = await confirmation()
    numbers = [2, 7]
    await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
    expect(await screen.findAllByText(/Данные создания изменились/)).not.toHaveLength(0)
    expect(generated).toHaveLength(0)
    expect(writes).toHaveLength(0)
    const next = await confirmation()
    await user.click(within(next.dialog).getByRole('button', {name: 'Создать'}))
    await screen.findByRole('heading', {name: 'Редактор маршрута'})
    expect(generated[0]).toMatchObject({mutation: {fulcrumNumbers: [2, 7]}})
}, 15_000)

test.each(['device', 'unit', 'session'] as const)(
    'не отправляет запись после смены %s во время предварительного чтения',
    async (change) => {
        const router = open()
        const {user, dialog} = await confirmation()
        const pending = deferred()
        unitDelay = pending.promise
        await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
        if (change === 'device')
            await user.click(screen.getByRole('button', {name: 'Выбрать STD3300'}))
        if (change === 'unit')
            await user.click(screen.getByRole('button', {name: 'Выбрать агрегат 13'}))
        if (change === 'session')
            act(() => {
                useSessionStore.getState().clearSession()
                useSessionStore
                    .getState()
                    .setSession({user: {id: 2, name: 'Другой', login: 'second'}, token: 'second'})
            })
        await act(async () => {
            pending.resolve()
            await pending.promise
        })
        await waitFor(() =>
            expect(screen.queryByText('Создание и проверка…')).not.toBeInTheDocument(),
        )
        expect(generated).toHaveLength(0)
        expect(writes).toHaveLength(0)
        expect(router.state.location.pathname).not.toBe('/editor/8')
    },
    15_000,
)

test('смена прибора после генерации блокирует Save до серверной записи', async () => {
    open()
    const {user, dialog} = await confirmation()
    const pending = deferred()
    generationDelay = pending.promise
    await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(generated).toHaveLength(1))
    await user.click(screen.getByRole('button', {name: 'Выбрать FALCON'}))
    await act(async () => {
        pending.resolve()
        await pending.promise
    })
    await waitFor(() => expect(screen.queryByText('Создание и проверка…')).not.toBeInTheDocument())
    expect(writes).toHaveLength(0)
}, 15_000)

test('новая сессия не наследует открытое подтверждение прежнего пользователя', async () => {
    open()
    await confirmation()
    act(() => {
        useSessionStore.getState().clearSession()
        useSessionStore
            .getState()
            .setSession({user: {id: 2, name: 'Другой', login: 'second'}, token: 'second'})
    })
    expect(screen.queryByRole('dialog', {name: /отсутствует. Создать/})).not.toBeInTheDocument()
    expect(generated).toHaveLength(0)
    expect(writes).toHaveLength(0)
})

test('Save повторно проверяет контекст после своего чтения определения', async () => {
    open()
    const {user, dialog} = await confirmation()
    const pending = deferred()
    deferredReadAt = routeReads + 2
    routeDelay = pending.promise
    await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(routeReads).toBe(deferredReadAt))
    await user.click(screen.getByRole('button', {name: 'Выбрать STD3300'}))
    await act(async () => {
        pending.resolve()
        await pending.promise
    })
    await waitFor(() => expect(screen.queryByText('Создание и проверка…')).not.toBeInTheDocument())
    expect(generated).toHaveLength(1)
    expect(writes).toHaveLength(0)
}, 15_000)

test('размонтирование во время Save preflight не отправляет запись и не заполняет кэш созданным маршрутом', async () => {
    open()
    const {user, dialog} = await confirmation()
    const pending = deferred()
    deferredReadAt = routeReads + 2
    routeDelay = pending.promise
    await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(routeReads).toBe(deferredReadAt))
    cleanup()
    await act(async () => {
        pending.resolve()
        await pending.promise
    })
    expect(generated).toHaveLength(1)
    expect(writes).toHaveLength(0)
    expect(queryClient.getQueryData(queryKeys.routesEditor.list(12, false))).toEqual([])
}, 15_000)

test('не повторяет неизвестную запись и подтверждает результат чтением', async () => {
    const router = open()
    const {user, dialog} = await confirmation()
    timeoutWrite = true
    await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
    const check = await screen.findByRole('button', {name: 'Проверить результат создания'})
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(writes).toHaveLength(1)
    await user.click(check)
    await screen.findByRole('heading', {name: 'Редактор маршрута'})
    expect(router.state.location.pathname).toBe('/editor/8')
    expect(writes).toHaveLength(1)
}, 15_000)

test('несовпавший readback не считается созданным маршрутом', async () => {
    const router = open()
    const {user, dialog} = await confirmation()
    invalidReadback = true
    await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
    await screen.findByRole('button', {name: 'Проверить результат создания'})
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(router.state.location.pathname).toBe('/new')
    expect(writes).toHaveLength(1)
}, 15_000)

test.each([1, 2])(
    'не создаёт второй маршрут уже существующего вида: %s определений',
    async (count) => {
        stored = Array.from({length: count}, (_, index) => ({
            ...wireRoute,
            id: 8 + index,
            routeTypeId: 17,
        }))
        const router = open()
        const user = userEvent.setup()
        expect(
            await screen.findByText(
                count === 1
                    ? 'Маршрут этого вида уже существует.'
                    : 'Найдено несколько маршрутов этого вида. Выберите нужный в списке.',
            ),
        ).toBeVisible()
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
        expect(screen.queryByRole('button', {name: 'Добавить опору'})).not.toBeInTheDocument()
        const openExisting = screen.queryByRole('button', {name: 'Открыть существующий маршрут'})
        expect(!!openExisting).toBe(count === 1)
        if (openExisting) await user.click(openExisting)
        expect(router.state.location.pathname).toBe(count === 1 ? '/editor/8' : '/new')
        expect(writes).toHaveLength(0)
        expect(generated).toHaveLength(0)
    },
)

test.each([{numbers: [1, 3]}, {numbers: []}])(
    'ручной старт СТД-500 с опорами %s открывает редактор без API-записи',
    async (input) => {
        numbers = input.numbers
        open()
        const user = userEvent.setup()
        const add = await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000})
        await user.click(add)
        await waitFor(() => expect(manual).toHaveBeenCalledTimes(1))
        expect(manual).toHaveBeenCalledWith(
            expect.objectContaining({
                uid: 12,
                analyzerId: '501',
                modelId: 7,
                name: '2 -Насос',
                fulcrumNumbers: numbers,
            }),
        )
        expect(writes).toHaveLength(0)
        expect(generated).toHaveLength(0)
    },
    15_000,
)

test('ручной старт не открывает другой тип прибора после изменения реестра', async () => {
    open()
    const user = userEvent.setup()
    const add = await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000})
    numbers = []
    registry = [
        {
            id: 501,
            name: 'Другой прибор',
            model_id: 35,
            physical_model: 'СТД-3300',
            device_type: 'STD3300',
        },
    ]
    await user.click(add)
    expect(await screen.findAllByText(/Параметры выбранного прибора изменились/)).not.toHaveLength(
        0,
    )
    expect(manual).not.toHaveBeenCalled()
    expect(writes).toHaveLength(0)
    expect(generated).toHaveLength(0)
})

test.each([
    ['Основной', 'standard', 6],
    ['Специальный', 'special', 3],
    ['СКЗ', 'rms', 3],
] as const)(
    'СТД-3300: первая опора для вида %s создаётся только после подтверждения и readback',
    async (label, template, count) => {
        initial = 'STD3300'
        const router = open()
        const user = userEvent.setup()
        await user.click(await screen.findByRole('combobox', {name: 'Вид маршрута'}))
        await user.click(screen.getByRole('option', {name: label}))
        await user.click(
            await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000}),
        )
        const dialog = await screen.findByRole('dialog', {name: 'Создать маршрут и добавить опору'})
        await user.click(within(dialog).getByRole('combobox', {name: 'Номер опоры'}))
        await user.click(screen.getByRole('option', {name: /^3$/}))
        expect(writes).toHaveLength(0)
        await user.click(
            within(dialog).getByRole('button', {name: 'Создать маршрут и добавить опору'}),
        )
        await screen.findByRole('heading', {name: 'Редактор маршрута'})
        expect(router.state.location.pathname).toBe('/editor/8')
        expect(writes).toHaveLength(1)
        expect(writes[0]).toMatchObject({
            routeContractVersion: 5,
            measureRoute: {
                id: -1,
                targetDeviceTypeCode: 18,
                items: [],
                deviceExtension: {
                    config: {usedChannels: 1, channelSensitivity1: 100, channelSensitivity2: 100},
                    synthesis: {
                        template,
                        groups: [
                            {fulcrumNo: 3, direction: 'Horz'},
                            {fulcrumNo: 3, direction: 'Vert'},
                            {fulcrumNo: 3, direction: 'Axial'},
                        ],
                    },
                },
            },
        })
        expect((stored[0] as {items: unknown[]}).items).toHaveLength(count)
        expect(routeReads).toBeGreaterThanOrEqual(4)
        expect(generated).toHaveLength(0)
        expect(manual).not.toHaveBeenCalled()
    },
    15000,
)

test.each(['Основной', 'Специальный', 'СКЗ'])(
    'СТД-3300: отмена первой опоры вида %s не записывает маршрут',
    async (label) => {
        initial = 'STD3300'
        open()
        const user = userEvent.setup()
        await user.click(await screen.findByRole('combobox', {name: 'Вид маршрута'}))
        await user.click(screen.getByRole('option', {name: label}))
        await user.click(
            await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000}),
        )
        const dialog = await screen.findByRole('dialog', {name: 'Создать маршрут и добавить опору'})
        await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
        expect(writes).toHaveLength(0)
        expect(manual).not.toHaveBeenCalled()
    },
    15000,
)

test.each([
    ['Основной', 'standard', 12],
    ['Специальный', 'special', 6],
    ['СКЗ', 'rms', 6],
] as const)(
    'СТД-3300: стандарт %s создаёт все реальные опоры',
    async (label, template, count) => {
        initial = 'STD3300'
        open()
        const user = userEvent.setup()
        await user.click(await screen.findByRole('combobox', {name: 'Вид маршрута'}))
        await user.click(screen.getByRole('option', {name: label}))
        const {dialog} = await confirmation()
        expect(within(dialog).queryByText(/Legacy/i)).not.toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', {name: 'Создать'}))
        await screen.findByRole('heading', {name: 'Редактор маршрута'})
        expect(writes).toHaveLength(1)
        expect(writes[0]).toMatchObject({
            measureRoute: {
                deviceExtension: {
                    synthesis: {
                        template,
                        groups: expect.arrayContaining([
                            {fulcrumNo: 1, direction: 'Horz'},
                            {fulcrumNo: 3, direction: 'Axial'},
                        ]),
                    },
                },
            },
        })
        expect((stored[0] as {items: unknown[]}).items).toHaveLength(count)
    },
    15000,
)

test.each([false, true])(
    'СТД-3300: неподтверждённая первая запись блокирует повтор и проверяется чтением (timeout=%s)',
    async (timeout) => {
        initial = 'STD3300'
        timeoutWrite = timeout
        invalidReadback = !timeout
        const router = open()
        const user = userEvent.setup()
        await user.click(
            await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000}),
        )
        const dialog = await screen.findByRole('dialog', {name: 'Создать маршрут и добавить опору'})
        await user.click(
            within(dialog).getByRole('button', {name: 'Создать маршрут и добавить опору'}),
        )
        const check = await screen.findByRole('button', {name: 'Проверить результат создания'})
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
        expect(screen.queryByRole('button', {name: 'Добавить опору'})).not.toBeInTheDocument()
        await user.click(check)
        await waitFor(() =>
            expect(router.state.location.pathname).toBe(timeout ? '/editor/8' : '/new'),
        )
        expect(writes).toHaveLength(1)
    },
    15000,
)

test.each(['device', 'unit', 'session'] as const)(
    'СТД-3300: смена %s во время собственного preflight блокирует первую запись',
    async (change) => {
        initial = 'STD3300'
        const router = open()
        const user = userEvent.setup()
        await user.click(
            await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000}),
        )
        const dialog = await screen.findByRole('dialog', {name: 'Создать маршрут и добавить опору'})
        const pending = deferred()
        deferredReadAt = routeReads + 2
        routeDelay = pending.promise
        await user.click(
            within(dialog).getByRole('button', {name: 'Создать маршрут и добавить опору'}),
        )
        await waitFor(() => expect(routeReads).toBe(deferredReadAt))
        if (change === 'device')
            await user.click(screen.getByRole('button', {name: 'Выбрать STD500'}))
        if (change === 'unit')
            await user.click(screen.getByRole('button', {name: 'Выбрать агрегат 13'}))
        if (change === 'session')
            act(() => {
                useSessionStore.getState().clearSession()
                useSessionStore
                    .getState()
                    .setSession({user: {id: 2, name: 'Другой', login: 'second'}, token: 'second'})
            })
        await act(async () => {
            pending.resolve()
            await pending.promise
        })
        await waitFor(() =>
            expect(screen.queryByText('Создание и проверка…')).not.toBeInTheDocument(),
        )
        expect(writes).toHaveLength(0)
        expect(router.state.location.pathname).toBe('/new')
    },
    15000,
)

test.each(['aggregate', 'registry', 'kind', 'duplicate'] as const)(
    'СТД-3300: проверяет %s заново перед созданием первой опоры',
    async (change) => {
        initial = 'STD3300'
        open()
        const user = userEvent.setup()
        await user.click(
            await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000}),
        )
        const dialog = await screen.findByRole('dialog', {name: 'Создать маршрут и добавить опору'})
        const originalName = types[0]!.name
        if (change === 'aggregate') numbers = [7]
        if (change === 'registry') registry = []
        if (change === 'kind') types[0]!.name = 'Специальный'
        if (change === 'duplicate') stored = [wireRoute]
        try {
            await user.click(
                within(dialog).getByRole('button', {name: 'Создать маршрут и добавить опору'}),
            )
            await waitFor(() =>
                expect(screen.queryByText('Создание и проверка…')).not.toBeInTheDocument(),
            )
            expect(writes).toHaveLength(0)
        } finally {
            types[0]!.name = originalName
        }
    },
    15000,
)

test('СТД-3300: отсутствие поддержки не позволяет создать первую опору', async () => {
    initial = 'STD3300'
    capabilitySupported = false
    open()
    expect(
        await screen.findByText(/Создание маршрута СТД-3300 пока недоступно/, {}, {timeout: 5000}),
    ).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Добавить опору'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(writes).toHaveLength(0)
})

test('СТД-3300: ручной номер первой опоры доступен без конфигурации и проверяет границы', async () => {
    initial = 'STD3300'
    numbers = []
    open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000}))
    const dialog = await screen.findByRole('dialog', {name: 'Создать маршрут и добавить опору'})
    const input = within(dialog).getByRole('spinbutton', {name: 'Номер опоры'})
    const create = within(dialog).getByRole('button', {name: 'Создать маршрут и добавить опору'})
    expect(create).toBeDisabled()
    await user.type(input, '0')
    expect(create).toBeDisabled()
    await user.clear(input)
    await user.type(input, '1001')
    expect(create).toBeDisabled()
    await user.clear(input)
    await user.type(input, '77')
    expect(create).toBeEnabled()
    await user.click(create)
    await screen.findByRole('heading', {name: 'Редактор маршрута'})
    expect(writes[0]).toMatchObject({
        measureRoute: {
            deviceExtension: {
                synthesis: {
                    groups: [
                        {fulcrumNo: 77, direction: 'Horz'},
                        {fulcrumNo: 77, direction: 'Vert'},
                        {fulcrumNo: 77, direction: 'Axial'},
                    ],
                },
            },
        },
    })
})
