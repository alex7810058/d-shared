import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {StrictMode} from 'react'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {
    ApiResponseError,
    apiIfaces,
    apiMethods,
    diezApi,
    queryClient,
    queryKeys,
    RequestContextChangedError,
} from '@/shared/api'

import {etalonRouteRepository} from '../api/etalon-route-repository'
import {parseRoutes} from '../api/parsers'
import {standardPreviewRepository} from '../api/standard-preview-repository'
import {buildStd3300FunctionPlan, std3300ExpectedItems} from '../devices/std3300/model/std3300-edit'
import type {JsonObject, MeasureRoute} from '../model/types'
import {wireRoute} from './fixtures'
import {unitWithoutNumbers, unitWithNumbers} from './fulcrum-fixture'
import {mockLinkedRouteDelete} from './linked-route-delete-fixture'
import {serverPreviewResponse} from './server-preview-fixture'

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
                name: 'Завод',
                parentId: null,
                kind: 'placement',
                order: 0,
            },
        ],
        getUnits: async () =>
            [12, 13].map((id) => ({
                id: 'unit:' + id,
                sourceId: String(id),
                name: id === 12 ? 'Насос' : 'Вентилятор',
                parentId: 'placement:1',
                kind: 'unit',
                order: 0,
            })),
    },
}))

type WireItem = (typeof wireRoute.items)[number]
type StoredRoute = Omit<typeof wireRoute, 'items'> & {
    targetDeviceTypeCode?: number | null
    items: (Omit<WireItem, 'measurementConfig'> & {measurementConfig: {standard: JsonObject}})[]
}

let persisted: StoredRoute[]
let writeFails: boolean
let readsFail: boolean
let generationFails: boolean
let catalogFails: boolean
let withoutFulcrumNumbers: boolean
let identitySupported: boolean
let analyzerFamily: 'STD500' | 'STD3300'
let falconRegistered: boolean
const routers: ReturnType<typeof createMemoryRouter>[] = []
const writes: unknown[] = []
let etalonFailure: 'empty' | 'stale' | 'timeout' | 'read-fails' | 'dropped' | null
let etalonRetainFirst: boolean
let afterEtalonWrite: (() => void) | undefined
let etalonOutside: number[]
let etalonWrites: unknown[]

const etalonExpectedItem = {
    ...wireRoute.items[0]!,
    enabled: true,
    sortOrder: 0,
    measurementConfig: {
        standard: {...wireRoute.items[0]!.measurementConfig.standard, upperFreq: 1579},
    },
}

function std500Source(): StoredRoute {
    return {
        ...structuredClone(wireRoute),
        targetDeviceTypeCode: 21,
        items: serverPreviewResponse({}, [1]).measureRoute.items.map((item, index) => ({
            ...wireRoute.items[0]!,
            ...item,
            id: 81 + index,
        })),
    }
}

function std510Source(): StoredRoute {
    const route = structuredClone(wireRoute)
    for (const item of route.items) item.measurementConfig.standard.deviceType = 'STD510'
    return {...route, targetDeviceTypeCode: 22}
}

beforeEach(() => {
    localStorage.removeItem('diez:measure-route:1:12')
    localStorage.removeItem('diez.workspace.1.analyzer')
    queryClient.clear()
    persisted = [structuredClone(wireRoute)]
    writeFails = false
    readsFail = false
    generationFails = false
    catalogFails = false
    withoutFulcrumNumbers = false
    identitySupported = true
    analyzerFamily = 'STD500'
    falconRegistered = true
    writes.length = 0
    etalonFailure = null
    etalonRetainFirst = false
    afterEtalonWrite = undefined
    etalonOutside = []
    etalonWrites = []
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse, options) => {
        if (
            request.method === apiMethods.getDevices &&
            (request.data as {scope?: string})?.scope === 'types'
        )
            return parse([
                {
                    deviceTypeCode: 21,
                    deviceType: analyzerFamily,
                    displayName: analyzerFamily === 'STD500' ? 'СТД-500' : 'СТД-3300',
                    runtimeModelId: analyzerFamily === 'STD500' ? 21 : 18,
                },
                ...(falconRegistered
                    ? [
                          {
                              deviceTypeCode: 16,
                              deviceType: 'FALCON',
                              displayName: 'Falcon',
                              runtimeModelId: 11,
                          },
                      ]
                    : []),
            ])
        if (request.method === apiMethods.getDevices)
            return parse([
                {
                    id: 4,
                    name: 'Анализатор стенда',
                    model_id: analyzerFamily === 'STD500' ? 21 : 18,
                    physical_model: analyzerFamily === 'STD500' ? 'СТД-500' : 'СТД-3300',
                    device_type: analyzerFamily,
                },
                ...(falconRegistered
                    ? [
                          {
                              id: 5,
                              model_id: 11,
                              name: 'Falcon',
                              physical_model: 'Falcon-2',
                              device_type: 'Falcon',
                          },
                      ]
                    : []),
            ])
        if (request.iface === 'catalog' && catalogFails) throw new Error('Справочник недоступен')
        if (request.method === 'getList')
            return parse(
                request.iface === 'unit'
                    ? [
                          withoutFulcrumNumbers
                              ? {...unitWithoutNumbers, id: 12}
                              : {...unitWithNumbers(12, [1, 3]), unitid: '123', name: 'Насос'},
                      ]
                    : request.iface === 'deviceModel'
                      ? [
                            {id: 11, name: 'Falcon'},
                            {id: 18, name: 'STD3300'},
                            {id: 21, name: 'STD500'},
                        ]
                      : request.iface === 'catalog'
                        ? [{id: 9, type: 'route'}]
                        : [
                              {id: 17, name: 'Основной', catalog_id: 9},
                              {id: 18, name: 'Специальный', catalog_id: 9},
                              {id: 19, name: 'СКЗ', catalog_id: 9},
                          ],
            )
        if (request.method === 'getUnits')
            return parse([{id: 12, channels: [{unitChannelNo: 1, name: 'Вибрация'}]}])
        if (request.method === apiMethods.listEtalons)
            return parse({
                contractVersion: 1,
                items: [
                    {
                        etalonId: 31,
                        name: 'Эталон насоса',
                        revision: 4,
                        archived: false,
                        parentCategoryId: null,
                    },
                ],
                databaseWritePerformed: false,
            })
        if (
            request.method === apiMethods.previewEtalonMeasureRoute ||
            request.method === apiMethods.applyEtalonMeasureRoute
        ) {
            const data = request.data as {targetUid: number; targetRouteId: number}
            const target = persisted.find(
                ({uid, id}) => uid === data.targetUid && id === data.targetRouteId,
            )!
            const retained = etalonRetainFirst ? target.items[0] : undefined
            const items = [{...etalonExpectedItem, id: 401}, ...(retained ? [retained] : [])]
            const expectedItems = items.map(({id: _id, ...item}) => item)
            const details = {
                contractVersion: 1,
                etalonId: 31,
                revision: 4,
                targetUid: target.uid,
                targetRouteId: target.id,
                routeTypeId: target.routeTypeId,
                sourceRouteId: 301,
                sourceItemCount: expectedItems.length,
                targetItemCount: target.items.length,
                outOfRangeFulcrums: etalonOutside,
                previewSha256: 'a'.repeat(64),
                expectedItems,
            }
            if (request.method === apiMethods.previewEtalonMeasureRoute) {
                if (etalonFailure === 'empty')
                    throw new ApiResponseError('ETALON_ROUTE_EMPTY_SOURCE')
                return parse({...details, databaseWritePerformed: false, readOnly: true})
            }
            etalonWrites.push(request.data)
            if (etalonFailure === 'stale') throw new ApiResponseError('ETALON_ROUTE_STALE')
            if (etalonFailure === 'dropped') throw new Error('TIMEOUT')
            persisted = persisted.map((route) =>
                route.id === target.id ? {...route, items} : route,
            )
            afterEtalonWrite?.()
            if (etalonFailure === 'read-fails') readsFail = true
            if (etalonFailure === 'timeout') throw new Error('TIMEOUT')
            return parse({...details, databaseWritePerformed: true})
        }
        if (request.method === 'getMeasureRoutes') {
            if (options?.isCurrent?.() === false) throw new RequestContextChangedError()
            if (readsFail) throw new Error('TIMEOUT')
            return parse(persisted)
        }
        if (request.method === 'getStd500FrontendCapabilities')
            return parse({
                frontendApiContractVersion: 1,
                routeContractVersion: 5,
                saveUploadsToDevice: false,
                serverAssignedAggregateIdentitySupported: identitySupported,
                routeSaveSupported: true,
                routeEditorMutationSupported: true,
                methods: {
                    routeSave: 'std500RouteSaveRequest',
                    routeEditorMutation: 'std500RouteEditorMutationRequest',
                },
                editorCapabilities: {
                    routeKinds: [
                        {kind: 'MAIN', routeTypeId: 17, roundedDirections: ['Vert', 'Horz']},
                    ],
                    directions: ['Vert', 'Horz', 'Axial'],
                    modes: ['Ordinary', 'Rounded'],
                },
            })
        if (request.method === 'std500RouteEditorMutationRequest') {
            if (generationFails) throw new Error('Генератор недоступен')
            const data = request.data as {
                measureRoute: JsonObject
                mutation: {fulcrumNumbers?: number[]; targetFulcrumNo?: number}
            }
            const numbers =
                data.mutation.fulcrumNumbers ??
                (data.mutation.targetFulcrumNo == null
                    ? undefined
                    : [data.mutation.targetFulcrumNo])
            return parse({
                ...serverPreviewResponse(data.measureRoute, numbers),
                routeSemanticSha256: 'a'.repeat(64),
            })
        }
        if (request.method === 'getDiagnosticRoutes')
            return parse([
                {
                    id: 18,
                    uid: 12,
                    name: 'Диагностика',
                    measureRouteId: 8,
                    measureRoute: {id: 8, routeTypeId: 17},
                    routeContractVersion: 5,
                    items: [
                        {
                            id: 81,
                            diagnosisConfig: {
                                standard: {
                                    fulcrumNo: 1,
                                    direction: 'Vert',
                                    inputKind: 'Spectrum',
                                    mode: 'Diagnostic',
                                    units: 'Speed',
                                    upperFreq: 1000,
                                },
                            },
                        },
                    ],
                },
            ])
        if (
            request.method === 'putMeasureRoute' ||
            request.method === apiMethods.std500RouteSaveRequest
        ) {
            writes.push(request.data)
            if (writeFails) throw new Error('TIMEOUT')
            const draft = (request.data as {measureRoute: StoredRoute}).measureRoute
            const savedRouteId =
                draft.id < 0 ? Math.max(8, ...persisted.map((r) => r.id)) + 1 : draft.id
            const targetDeviceTypeCode = persisted.find(
                (route) => route.id === draft.id,
            )?.targetDeviceTypeCode
            const itemIdMap: Record<string, number> = {}
            persisted = [
                {
                    ...draft,
                    id: savedRouteId,
                    ...(targetDeviceTypeCode !== undefined ? {targetDeviceTypeCode} : {}),
                    routeContractVersion: 5,
                    deviceSnapshot: null,
                    items: draft.items.map((item, index) => {
                        if (item.id > 0) return item
                        const id = 1000 + index
                        itemIdMap[String(item.id)] = id
                        return {...item, id}
                    }),
                },
                ...persisted.filter((route) => route.id !== savedRouteId),
            ]
            return parse({
                routeContractVersion: request.method === apiMethods.std500RouteSaveRequest ? 1 : 5,
                deviceWritePerformed: false,
                saveIsUpload: false,
                routeIdMap: draft.id < 0 ? {[String(draft.id)]: savedRouteId} : null,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: draft.items.length,
                itemIdMap,
            })
        }
        throw new Error('Неожиданный метод: ' + request.method)
    })
})

afterEach(() => {
    toast.dismiss()
    routers.forEach((router) => router.dispose())
    routers.length = 0
    queryClient.clear()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

function open(path = '/routes?node=unit%3A12&route=8&function=81') {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    const router = createMemoryRouter(routes, {initialEntries: [path]})
    routers.push(router)
    render(
        <StrictMode>
            <RouterProvider router={router} />
        </StrictMode>,
        {wrapper: AppProviders},
    )
    return router
}

test('отсутствующий основной открывается в общем редакторе без отдельного входа создания', async () => {
    persisted = []
    open('/routes?node=unit%3A12')
    expect(await screen.findByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        'Основной',
    )
    expect(screen.queryByRole('button', {name: 'Новый маршрут'})).not.toBeInTheDocument()
    expect(
        screen.queryByRole('heading', {name: 'Новый измерительный маршрут'}),
    ).not.toBeInTheDocument()
    expect(screen.getByText('В маршруте пока нет функций.')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(writes).toHaveLength(0)
})

test.each(['Основной', 'Специальный', 'СКЗ'])(
    'восстанавливает выбранный пустой вид «%s» после перехода между разделами',
    async (name) => {
        persisted = []
        const user = userEvent.setup()
        open('/routes?node=unit%3A12')
        await user.click(await screen.findByRole('combobox', {name: 'Маршрут агрегата'}))
        await user.click(screen.getByRole('option', {name: `${name} · 0 функц.`}))
        await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
        await user.click(await screen.findByRole('link', {name: 'Маршруты'}))
        await waitFor(() =>
            expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
                name,
            ),
        )
        expect(writes).toHaveLength(0)
    },
)

test.each([
    ['Основной', 17],
    ['Специальный', 18],
    ['СКЗ', 19],
] as const)(
    'восстанавливает сохранённый маршрут «%s» после перехода между разделами',
    async (name, typeId) => {
        persisted = [17, 18, 19].map((id) => ({...wireRoute, id: id + 100, routeTypeId: id}))
        const user = userEvent.setup()
        open('/routes?node=unit%3A12')
        await user.click(await screen.findByRole('combobox', {name: 'Маршрут агрегата'}))
        await user.click(screen.getByRole('option', {name: new RegExp(`^${name} ·`)}))
        await waitFor(() =>
            expect(localStorage.getItem('diez:measure-route:1:12')).toBe(String(typeId + 100)),
        )
        await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
        await user.click(await screen.findByRole('link', {name: 'Маршруты'}))
        await waitFor(() =>
            expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
                name,
            ),
        )
    },
)

test('прежняя ссылка создания существующего вида сразу открывает его редактор', async () => {
    open('/routes?node=unit%3A12&action=create&createType=17')
    expect(await screen.findByRole('button', {name: 'Опора 1'})).toBeVisible()
    expect(screen.queryByText('Маршрут этого вида уже существует.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Новый маршрут'})).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
})

test('прежняя ссылка создания сохраняет явный ID среди нескольких определений вида', async () => {
    persisted = [wireRoute, {...wireRoute, id: 9}]
    const router = open('/routes?node=unit%3A12&route=9&action=create&createType=17')
    expect(await screen.findByRole('button', {name: 'Опора 1'})).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent('№9')
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('9')
    expect(writes).toHaveLength(0)
})

test('стандарт отсутствующего вида подтверждается в workspace и открывает проверенный маршрут', async () => {
    persisted = []
    const user = userEvent.setup()
    const router = open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'СТД-500'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(standard).toBeEnabled())
    expect(writes).toHaveLength(0)
    await user.click(standard)
    const confirmation = await screen.findByRole('dialog', {name: /отсутствует. Создать/})
    await user.click(within(confirmation).getByRole('button', {name: 'Отмена'}))
    expect(writes).toHaveLength(0)
    await user.click(standard)
    await user.click(
        within(await screen.findByRole('dialog', {name: /отсутствует. Создать/})).getByRole(
            'button',
            {name: 'Создать'},
        ),
    )
    expect(await screen.findByRole('button', {name: 'Опора 3'})).toBeVisible()
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('9')
    expect(new URLSearchParams(router.state.location.search).get('action')).toBeNull()
    expect(persisted[0]).toMatchObject({id: 9, uid: 12, routeTypeId: 17, name: '123 -Насос'})
    expect(writes).toHaveLength(1)
    expect(screen.queryByRole('button', {name: 'Новый маршрут'})).not.toBeInTheDocument()
}, 15_000)

test('неопределённый результат создания блокирует выбор другого вида до сверки', async () => {
    persisted = []
    writeFails = true
    const user = userEvent.setup()
    open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'СТД-500'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(standard).toBeEnabled())
    await user.click(standard)
    await user.click(
        within(await screen.findByRole('dialog', {name: /отсутствует. Создать/})).getByRole(
            'button',
            {name: 'Создать'},
        ),
    )
    await screen.findByRole('button', {name: 'Проверить результат создания'})
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toBeDisabled()
    expect(standard).toBeDisabled()
    expect(writes).toHaveLength(1)
}, 15_000)

test('устаревшая ссылка на временный маршрут показывает ошибку справочника и повторяет чтение', async () => {
    persisted = []
    catalogFails = true
    open('/routes?node=unit%3A12&route=-1')
    expect(await screen.findByText('Не удалось определить основной маршрут')).toBeVisible()
    expect(screen.queryByText('Маршрутов пока нет')).not.toBeInTheDocument()
    catalogFails = false
    await userEvent.click(screen.getByRole('button', {name: 'Повторить загрузку маршрутов'}))
    expect(await screen.findByText('В маршруте пока нет функций.')).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Новый маршрут'})).not.toBeInTheDocument()
    expect(writes).toEqual([])
})

test('запоминает выбранный диагностический маршрут агрегата', async () => {
    localStorage.removeItem('diez:diagnostic-route:12')
    open('/routes?node=unit%3A12&purpose=diagnostic&route=18')
    await waitFor(() => expect(localStorage.getItem('diez:diagnostic-route:12')).toBe('18'))
    localStorage.removeItem('diez:diagnostic-route:12')
})

test('автоматически открывает существующий основной маршрут без запроса генерации', async () => {
    open('/routes?node=unit%3A12')
    expect(await screen.findByRole('button', {name: 'Опора 1'})).toBeVisible()
    expect(
        vi
            .spyOn(diezApi, 'request')
            .mock.calls.some(([row]) => row.method === 'std500RouteEditorMutationRequest'),
    ).toBe(false)
})

test('без выбранного анализатора не создаёт временный СТД-500 и не запускает запись', async () => {
    persisted = []
    const router = open('/routes?node=unit%3A12')
    expect(await screen.findByText('В маршруте пока нет функций.')).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Новый маршрут'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull()
    const requests = vi.spyOn(diezApi, 'request').mock.calls.map(([request]) => request)
    expect(
        requests.filter((row) => row.method === apiMethods.std500RouteEditorMutationRequest),
    ).toHaveLength(0)
    expect(
        requests.some(
            (row) =>
                row.method === apiMethods.std500RouteSaveRequest ||
                row.method === apiMethods.putMeasureRoute,
        ),
    ).toBe(false)
    expect(persisted).toEqual([])
})

test('ссылка создания очищает устаревшее семейство и сохраняет исходный маршрут до успеха', async () => {
    const router = open(
        '/routes?node=unit%3A12&route=8&action=create&createType=18&createFamily=STD3300',
    )
    expect(await screen.findByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        'Специальный',
    )
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('createFamily')).toBeNull(),
    )
    expect(new URLSearchParams(router.state.location.search).get('createType')).toBe('18')
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    expect(persisted).toEqual([wireRoute])
    expect(writes).toHaveLength(0)
})

test('устаревший route=-1 не выбирает сохранённый основной маршрут автоматически', async () => {
    persisted = [std500Source()]
    const router = open('/routes?node=unit%3A12&route=-1')
    expect(await screen.findByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        'Выберите маршрут',
    )
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('-1')
    expect(screen.queryByRole('button', {name: 'Опора 1'})).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
    expect(
        vi
            .spyOn(diezApi, 'request')
            .mock.calls.some(
                ([request]) => request.method === apiMethods.std500RouteEditorMutationRequest,
            ),
    ).toBe(false)
})

test('ручное начало явно открывает временный СТД-500 без генерации и записи', async () => {
    persisted = []
    const user = userEvent.setup()
    const router = open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(
        await screen.findByRole('option', {
            name: analyzerFamily === 'STD500' ? 'СТД-500' : 'СТД-3300',
        }),
    )
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await user.click(await screen.findByRole('button', {name: 'Добавить опору'}))
    expect(await screen.findByRole('form', {name: 'Добавить маршрут опоры'})).toBeVisible()
    expect(await screen.findByText('В маршруте пока нет функций.')).toBeVisible()
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('-1')
    expect(new URLSearchParams(router.state.location.search).get('action')).toBeNull()
    expect(writes).toHaveLength(0)
    expect(
        vi
            .spyOn(diezApi, 'request')
            .mock.calls.some(
                ([request]) => request.method === apiMethods.std500RouteEditorMutationRequest,
            ),
    ).toBe(false)
}, 15_000)

test('отмена перехода из ручного начала сохраняет временный маршрут и его функции', async () => {
    persisted = []
    const user = userEvent.setup()
    const router = open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(
        await screen.findByRole('option', {
            name: analyzerFamily === 'STD500' ? 'СТД-500' : 'СТД-3300',
        }),
    )
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await user.click(await screen.findByRole('button', {name: 'Добавить опору'}))
    await screen.findByText('В маршруте пока нет функций.')
    await user.click(await screen.findByRole('button', {name: 'Добавить маршрут опоры'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await screen.findByRole('button', {name: 'Опора 1'})
    const generation = vi
        .spyOn(diezApi, 'request')
        .mock.calls.find(
            ([request]) => request.method === apiMethods.std500RouteEditorMutationRequest,
        )
    expect(generation?.[0].data).toMatchObject({
        measureRoute: {id: -1, uid: 12, name: '123 -Насос'},
        mutation: {action: 'add-fulcrum-standard', targetFulcrumNo: 1},
    })
    await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
    await user.click(screen.getByRole('option', {name: /Специальный/}))
    const dialog = await screen.findByRole('dialog', {name: 'Есть несохранённые изменения'})
    await user.click(within(dialog).getByRole('button', {name: 'Остаться'}))
    expect(screen.getByRole('button', {name: 'Опора 1'})).toBeVisible()
    expect(
        screen.queryByRole('heading', {name: 'Новый измерительный маршрут'}),
    ).not.toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('-1')
    expect(new URLSearchParams(router.state.location.search).get('action')).toBeNull()
    expect(writes).toHaveLength(0)
}, 15_000)

test('обновление модели выбранного прибора закрывает явное ручное создание без записи', async () => {
    persisted = []
    const user = userEvent.setup()
    open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(
        await screen.findByRole('option', {
            name: analyzerFamily === 'STD500' ? 'СТД-500' : 'СТД-3300',
        }),
    )
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await user.click(await screen.findByRole('button', {name: 'Добавить опору'}))
    await screen.findByText('В маршруте пока нет функций.')
    analyzerFamily = 'STD3300'
    await act(async () => {
        await queryClient.invalidateQueries({queryKey: queryKeys.applicationAnalyzers})
    })
    expect(await screen.findByText('В маршруте пока нет функций.')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(writes).toHaveLength(0)
    expect(
        vi
            .spyOn(diezApi, 'request')
            .mock.calls.some(
                ([request]) => request.method === apiMethods.std500RouteEditorMutationRequest,
            ),
    ).toBe(false)
}, 15_000)

test('смена агрегата сбрасывает предыдущий маршрут и не создаёт временный маршрут', async () => {
    const router = open('/routes?node=unit%3A12&route=8')
    await screen.findByRole('button', {name: 'Опора 1'})
    const spy = vi.spyOn(diezApi, 'request')
    const previous = spy.getMockImplementation()!
    spy.mockImplementation(async (request, parse) => {
        if (request.method === 'getMeasureRoutes' && (request.data as {uid: number}).uid === 13)
            return parse([])
        if (request.iface === 'unit') return parse([unitWithNumbers(13, [1, 3])])
        return previous(request, parse)
    })
    await act(async () => {
        await router.navigate('/routes?node=unit%3A13&route=8')
    })
    expect(await screen.findByText('В маршруте пока нет функций.')).toBeVisible()
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull(),
    )
    expect(writes).toHaveLength(0)
    expect(
        spy.mock.calls.some(
            ([request]) => request.method === apiMethods.std500RouteEditorMutationRequest,
        ),
    ).toBe(false)
})

test('специальный маршрут не подменяет отсутствующий основной', async () => {
    persisted = [{...wireRoute, id: 9, routeTypeId: 18, name: 'Специальный'}]
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12')
    await screen.findByRole('combobox', {name: 'Маршрут агрегата'})
    expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull()
    await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
    await user.click(screen.getByRole('option', {name: 'Специальный · 1 функц. · FALCON'}))
    expect(await screen.findByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        'Специальный · 1 функц. · FALCON',
    )
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('9')
    expect(persisted[0]!.id).toBe(9)
    expect(writes).toHaveLength(0)
})

test('не запускает генерацию после ошибки чтения списка маршрутов', async () => {
    readsFail = true
    open('/routes?node=unit%3A12')
    await screen.findByText('Не удалось загрузить маршруты')
    expect(
        vi
            .spyOn(diezApi, 'request')
            .mock.calls.some(([row]) => row.method === 'std500RouteEditorMutationRequest'),
    ).toBe(false)
})

test('стандарт существующего маршрута формируется после подтверждения, после ошибки можно повторить', async () => {
    persisted = [std500Source()]
    generationFails = true
    const user = userEvent.setup()
    open('/routes?node=unit%3A12')
    await screen.findByRole('button', {name: 'Опора 1'})
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    await screen.findByText('Не удалось сформировать стандартный маршрут')
    generationFails = false
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    expect(await screen.findByRole('button', {name: 'Опора 3'})).toBeVisible()
    await waitFor(() => expect(writes).toHaveLength(1))
})

test('несколько основных определений требуют явного выбора и не запускают генерацию', async () => {
    persisted = [wireRoute, {...wireRoute, id: 9, name: 'Второй основной'}]
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12')
    await screen.findByText('Выберите основной маршрут')
    expect(
        vi
            .spyOn(diezApi, 'request')
            .mock.calls.some(([row]) => row.method === 'std500RouteEditorMutationRequest'),
    ).toBe(false)
    await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
    expect(screen.getByRole('option', {name: 'Основной · 1 функц. · FALCON · №8'})).toBeVisible()
    await user.click(screen.getByRole('option', {name: 'Основной · 1 функц. · FALCON · №9'}))
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        'Основной · 1 функц. · FALCON · №9',
    )
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('9')
    await user.click(screen.getByRole('link', {name: 'Приём данных'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await screen.findByRole('combobox', {name: 'Маршрут агрегата'})
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('9'),
    )
})

test('выбор отсутствующего вида открывает создание и не подменяет вид существующего маршрута', async () => {
    const user = userEvent.setup()
    const router = open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'Falcon'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))

    await screen.findByRole('combobox', {name: 'Маршрут агрегата'})
    expect(screen.getByText('Выбранный прибор — Falcon')).toBeVisible()
    expect(screen.queryByRole('combobox', {name: 'Анализатор маршрутов'})).not.toBeInTheDocument()

    for (const variant of ['Специальный', 'СКЗ']) {
        await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
        await user.click(screen.getByRole('option', {name: variant + ' · 0 функц.'}))
        expect(await screen.findByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
            variant + ' · 0 функц.',
        )
        expect(
            screen.queryByRole('heading', {name: 'Новый измерительный маршрут'}),
        ).not.toBeInTheDocument()
        expect(screen.getByText('В маршруте пока нет функций.')).toBeVisible()
        expect(screen.queryByRole('combobox', {name: 'Модель прибора'})).not.toBeInTheDocument()
        expect(new URLSearchParams(router.state.location.search).get('createFamily')).toBeNull()
        expect(screen.queryByRole('textbox', {name: 'Комментарий'})).not.toBeInTheDocument()
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
        expect(writes).toHaveLength(0)
        await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
        await user.click(screen.getByRole('option', {name: 'Основной · 1 функц. · FALCON'}))
        expect(await screen.findByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
            /^Основной · 1 функц\. · FALCON$/,
        )
    }
    expect(persisted).toEqual([wireRoute])
    falconRegistered = false
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.applicationAnalyzers}))
    expect(screen.getByText('Выбранный прибор — Falcon')).toBeVisible()
}, 15_000)

test.each([
    ['STD500', 'Нет'],
    ['STD3300', 'Нет'],
] as const)(
    'после ответа «%s / %s» открывает маршрут без записи неподдерживаемого формата',
    async (family, answer) => {
        analyzerFamily = family
        const unsupportedRoute = {...wireRoute, unsupportedRouteField: {version: 1}}
        persisted = [unsupportedRoute]
        const label = family === 'STD500' ? 'СТД-500' : 'СТД-3300'
        const user = userEvent.setup()
        open('/data-import?node=unit%3A12')
        await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
        await user.click(
            await screen.findByRole('option', {
                name: analyzerFamily === 'STD500' ? 'СТД-500' : 'СТД-3300',
            }),
        )
        await user.click(screen.getByRole('link', {name: 'Маршруты'}))
        const mismatch = await screen.findByRole('dialog', {
            name: 'Маршрут создан для другого прибора',
        })
        expect(mismatch).toHaveTextContent(
            `Текущий анализатор — ${label}. Прибор маршрута — FALCON.`,
        )
        expect(mismatch).toHaveTextContent('Преобразовать маршрут под текущий анализатор?')
        expect(within(mismatch).getByRole('button', {name: 'Да'})).toBeEnabled()
        await user.click(within(mismatch).getByRole('button', {name: answer}))
        const warning = await screen.findByRole('dialog', {name: 'Открытие маршрута'})
        await user.click(within(warning).getByRole('button', {name: 'Открыть маршрут'}))
        await user.click(screen.getByRole('button', {name: 'Раскрыть Вертикальное'}))
        await user.click(screen.getByRole('button', {name: /· №81$/}))
        const comment = screen.getByRole('textbox', {name: 'Комментарий'})
        expect(comment).toBeDisabled()
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
            /^Основной · 1 функц\. · FALCON$/,
        )
        expect(writes).toHaveLength(0)
        const requests = vi.spyOn(diezApi, 'request').mock.calls.map(([request]) => request.method)
        expect(requests).not.toContain(apiMethods.std500RouteEditorMutationRequest)
        expect(requests).not.toContain(apiMethods.std500RouteSaveRequest)
        expect(requests).not.toContain(apiMethods.previewMeasureRouteFunctionEdit)
        expect(requests).not.toContain(apiMethods.applyMeasureRouteFunctionEdit)
        expect(requests).not.toContain(apiMethods.putMeasureRoute)
        expect(persisted).toEqual([unsupportedRoute])
    },
)

test('предлагает пересчёт смешанного состава с неопределённой функцией', async () => {
    const item = wireRoute.items[0]!
    persisted = [
        {
            ...wireRoute,
            items: ['Undefined', 'STD500'].map((deviceType, index) => ({
                ...item,
                id: 81 + index,
                sortOrder: index,
                measurementConfig: {standard: {...item.measurementConfig.standard, deviceType}},
            })),
        },
    ]
    const user = userEvent.setup()
    open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(
        await screen.findByRole('option', {
            name: analyzerFamily === 'STD500' ? 'СТД-500' : 'СТД-3300',
        }),
    )
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    expect(await screen.findByRole('dialog', {name: 'Прибор маршрута не определён'})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Да'})).toBeEnabled()
    expect(writes).toHaveLength(0)
})

test('пустой Falcon открывается без пересчёта и предлагает стандарт выбранного СТД-3300', async () => {
    analyzerFamily = 'STD3300'
    persisted = [{...wireRoute, targetDeviceTypeCode: 16, items: []}]
    const requests = vi.spyOn(diezApi, 'request')
    const originalRequest = requests.getMockImplementation()!
    requests.mockImplementation(async (request, parse, options) => {
        if (request.method === apiMethods.getStd3300FrontendCapabilities)
            return parse({editorCapabilities: {semanticRouteStandardReplaceContractVersion: 1}})
        return originalRequest(request, parse, options)
    })
    const user = userEvent.setup()
    open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'СТД-3300'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    const button = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(button).toBeEnabled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(button)
    expect(
        await screen.findByRole('dialog', {name: 'Маршрут СТД-3300 отсутствует. Создать?'}),
    ).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Оставить текущий'}))
    expect(writes).toHaveLength(0)
})

async function replaceFalconWithStd3300(lostReadback: boolean) {
    analyzerFamily = 'STD3300'
    persisted = [
        {
            ...wireRoute,
            targetDeviceTypeCode: 16,
            items: Array.from({length: 72}, (_, index) => ({
                ...wireRoute.items[0]!,
                id: 81 + index,
                sortOrder: index,
                measurementConfig: {
                    standard: {
                        ...wireRoute.items[0]!.measurementConfig.standard,
                        fulcrumNo: Math.floor(index / 18) + 1,
                        inputKind: index % 2 ? 'Spectrum' : 'Scalar',
                        legacyDeviceTypeField: 16,
                    },
                },
            })),
        },
    ]
    const original = structuredClone(persisted)
    const requests = vi.spyOn(diezApi, 'request')
    const originalRequest = requests.getMockImplementation()!
    requests.mockImplementation(async (request, parse, options) => {
        if (request.method === apiMethods.getStd3300FrontendCapabilities)
            return parse({editorCapabilities: {semanticRouteStandardReplaceContractVersion: 1}})
        if (request.method === apiMethods.getList && request.iface === apiIfaces.unit)
            return parse([unitWithNumbers(12, [1, 2, 3, 4])])
        if (request.method === apiMethods.putMeasureRoute) {
            writes.push(request.data)
            const plan = buildStd3300FunctionPlan(parseRoutes(original, 12)[0]!, {
                action: 'replace-standard',
                kind: 'standard',
                scope: {kind: 'route', fulcrumNumbers: [1, 2, 3, 4]},
            })
            const items = std3300ExpectedItems(plan).map((item, i) => ({
                ...item,
                id: 500 + i,
                tagAddr: 'T' + i,
            }))
            persisted = [
                {
                    ...wireRoute,
                    targetDeviceTypeCode: 18,
                    deviceExtension: {
                        kind: 'STD3300',
                        contractVersion: 1,
                        config: {
                            usedChannels: 1,
                            channelSensitivity1: 100,
                            channelSensitivity2: 100,
                        },
                    },
                    items,
                } as unknown as StoredRoute,
            ]
            readsFail = lostReadback
            return parse({
                routeContractVersion: 5,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: 24,
                measureRouteItemsDeleted: 72,
                itemIdMap: Object.fromEntries(
                    std3300ExpectedItems(plan).map((row, i) => [row.id, 500 + i]),
                ),
            })
        }
        return originalRequest(request, parse, options)
    })
    const user = userEvent.setup()
    open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'СТД-3300'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    const button = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    expect(
        await screen.findByRole('dialog', {name: 'Маршрут СТД-3300 существует. Заменить?'}),
    ).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Оставить текущий'}))
    expect(writes).toHaveLength(0)
    expect(persisted).toEqual(original)
    await user.click(button)
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({
        measureRoute: {id: 8, targetDeviceTypeCode: 18, items: []},
        std3300SemanticRouteStandardReplace: {
            template: 'standard',
            scope: {kind: 'route', fulcrumNumbers: [1, 2, 3, 4]},
        },
    })
    if (lostReadback) {
        await screen.findByRole('button', {name: 'Проверить сохранение'})
        analyzerFamily = 'STD500'
        await act(() => queryClient.invalidateQueries({queryKey: queryKeys.applicationAnalyzers}))
        readsFail = false
        await user.click(screen.getByRole('button', {name: 'Проверить сохранение'}))
    }
    expect(await screen.findByText('Изменение маршрута сохранено.')).toBeVisible()
    expect(writes).toHaveLength(1)
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent('24 функц.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(requests.mock.calls.map(([r]) => r.method)).not.toContain(
        apiMethods.previewMeasureRouteDeviceConversion,
    )
}

test.each([false, true])(
    'отказ от пересчёта Falcon не мешает заменить его стандартом СТД-3300 (обрыв чтения %s)',
    replaceFalconWithStd3300,
    15000,
)

test('стандарт СТД-500 заменяет Falcon после отказа от пересчёта и открывает новый состав', async () => {
    analyzerFamily = 'STD500'
    const original = {
        ...wireRoute,
        name: 'DV8NEW_2 -ДВ-8 — сборка с нуля (учебный)_2',
        targetDeviceTypeCode: 16,
    }
    persisted = [original]
    const target = {...std500Source(), name: original.name}
    const items = target.items.map((row, i) => ({...row, id: -1 - i}))
    const requests = vi.spyOn(diezApi, 'request')
    const originalRequest = requests.getMockImplementation()!
    requests.mockImplementation(async (request, parse, options) => {
        if (request.method === apiMethods.previewStd500StandardRoute)
            return parse({
                uid: 12,
                measureRouteId: 8,
                routeKind: 'MAIN',
                readOnly: true,
                items,
                plannedMeasureRoute: {...target, items},
                sourceSemanticSha256: 'A'.repeat(64),
                planSemanticSha256: 'B'.repeat(64),
            })
        if (request.method === apiMethods.applyStd500StandardRoute) {
            writes.push(request.data)
            persisted = [{...target, items: target.items.map((row, i) => ({...row, id: 500 + i}))}]
            return parse({success: true, exactReadback: true, measureRouteId: 8})
        }
        return originalRequest(request, parse, options)
    })
    const user = userEvent.setup()
    open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'СТД-500'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    const button = screen.getByRole('button', {name: 'Стандартный маршрут'})
    await user.click(button)
    expect(
        await screen.findByRole('dialog', {name: 'Маршрут СТД-500 существует. Заменить?'}),
    ).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Оставить текущий'}))
    expect(writes).toHaveLength(0)
    expect(persisted).toEqual([original])
    await user.click(button)
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    expect(await screen.findByText('Стандартный маршрут СТД-500 сформирован.')).toBeVisible()
    expect(writes).toEqual([
        expect.objectContaining({measureRouteId: 8, routeKind: 'MAIN', confirmReplace: true}),
    ])
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent('STD-500')
    expect(requests.mock.calls.map(([r]) => r.method)).not.toContain(
        apiMethods.previewMeasureRouteDeviceConversion,
    )
}, 15000)

test.each([
    ['СТД-3300', 'Добавить опору'],
    ['СТД-500', 'Добавить маршрут опоры'],
])(
    'при замене %s на Falcon исходный редактор заблокирован до сверки записи',
    async (source, addLabel) => {
        const std3300 = {
            ...wireRoute,
            targetDeviceTypeCode: 18,
            deviceExtension: {
                kind: 'STD3300',
                contractVersion: 1,
                config: {usedChannels: 1, channelSensitivity1: 100, channelSensitivity2: 100},
            },
            items: wireRoute.items.map((row) => ({
                ...row,
                measurementConfig: {
                    standard: {
                        ...row.measurementConfig.standard,
                        deviceType: 'STD3300',
                        units: 'Accel',
                    },
                },
            })),
        }
        persisted = [source === 'СТД-3300' ? std3300 : std500Source()]
        const target = {...wireRoute, targetDeviceTypeCode: 16}
        const items = target.items.map((row) => ({...row, id: -1}))
        const requests = vi.spyOn(diezApi, 'request')
        const originalRequest = requests.getMockImplementation()!
        let finishWrite!: () => void
        const writing = new Promise<void>((resolve) => {
            finishWrite = resolve
        })
        requests.mockImplementation(async (request, parse, options) => {
            if (request.method === apiMethods.previewFalconStandardRoute)
                return parse({
                    uid: 12,
                    measureRouteId: 8,
                    routeKind: 'MAIN',
                    readOnly: true,
                    items,
                    plannedMeasureRoute: {...target, items},
                    sourceSemanticSha256: 'A'.repeat(64),
                    planSemanticSha256: 'B'.repeat(64),
                })
            if (request.method === apiMethods.applyFalconStandardRoute) {
                writes.push(request.data)
                await writing
                persisted = [{...target, items: target.items.map((row) => ({...row, id: 501}))}]
                readsFail = true
                return parse({success: true, exactReadback: true, measureRouteId: 8})
            }
            return originalRequest(request, parse, options)
        })
        const user = userEvent.setup()
        const router = open('/data-import?node=unit%3A12')
        await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
        await user.click(await screen.findByRole('option', {name: 'Falcon'}))
        await user.click(screen.getByRole('link', {name: 'Маршруты'}))
        await user.click(await screen.findByRole('button', {name: 'Нет'}))
        await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
        const add = await screen.findByRole('button', {name: addLabel})
        await waitFor(() => expect(add).toBeEnabled())
        await user.click(screen.getByRole('button', {name: 'Раскрыть Вертикальное'}))
        await user.click(
            screen.getByRole('button', {name: source === 'СТД-3300' ? /№81$/ : /№83$/}),
        )
        const remove = screen.getByRole('button', {name: 'Удалить функцию'})
        expect(remove).toBeEnabled()
        await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
        await user.click(await screen.findByRole('button', {name: 'Применить'}))
        await waitFor(() => expect(writes).toHaveLength(1))
        expect(add).toBeDisabled()
        expect(remove).toBeDisabled()
        finishWrite()
        const verify = await screen.findByRole('button', {name: 'Проверить сохранение'})
        expect(add).toBeDisabled()
        // Потеря регистрации запрещает новую замену, но не чтение уже записанного состава.
        falconRegistered = false
        await act(() => queryClient.invalidateQueries({queryKey: queryKeys.applicationAnalyzers}))
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
        readsFail = false
        await user.click(verify)
        expect(await screen.findByText('Стандартный маршрут Falcon сформирован.')).toBeVisible()
        expect(writes).toHaveLength(1)
        expect(new URLSearchParams(router.state.location.search).has('function')).toBe(false)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
            /Falcon/i,
        )
    },
    15000,
)

test('при потере регистрации Falcon подтверждение не переключается на исходный СТД-510', async () => {
    persisted = [std510Source()]
    const user = userEvent.setup()
    open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'Falcon'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Маршрут Falcon существует')
    falconRegistered = false
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.applicationAnalyzers}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(writes).toHaveLength(0)
})

test('кнопка повторно предлагает преобразование Falcon к выбранному СТД-500', async () => {
    analyzerFamily = 'STD500'
    const requests = vi.spyOn(diezApi, 'request')
    const user = userEvent.setup()
    open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'СТД-500'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    const button = await screen.findByRole('button', {
        name: 'Привести маршрут к выбранному прибору',
    })
    expect(button).toBeEnabled()
    await user.click(button)
    await user.click(await screen.findByRole('button', {name: 'Да'}))
    await waitFor(() =>
        expect(
            requests.mock.calls.some(
                ([request]) =>
                    request.method === apiMethods.previewMeasureRouteDeviceConversion &&
                    (request.data as {targetDeviceTypeCode?: number}).targetDeviceTypeCode === 21,
            ),
        ).toBe(true),
    )
    expect(writes).toHaveLength(0)
})

test('кнопка выбирает Falcon целью преобразования маршрута СТД-500', async () => {
    const requests = vi.spyOn(diezApi, 'request')
    persisted = [
        {
            ...wireRoute,
            targetDeviceTypeCode: 21,
            items: wireRoute.items.map((item) => ({
                ...item,
                measurementConfig: {
                    standard: {...item.measurementConfig.standard, deviceType: 'STD500'},
                },
            })),
        },
    ]
    const user = userEvent.setup()
    open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'Falcon'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    await user.click(
        await screen.findByRole('button', {name: 'Привести маршрут к выбранному прибору'}),
    )
    await user.click(await screen.findByRole('button', {name: 'Да'}))
    await waitFor(() =>
        expect(
            requests.mock.calls.some(
                ([request]) =>
                    request.method === apiMethods.previewMeasureRouteDeviceConversion &&
                    (request.data as {targetDeviceTypeCode?: number}).targetDeviceTypeCode === 16,
            ),
        ).toBe(true),
    )
    expect(writes).toHaveLength(0)
})

test('показывает прибор пустого определения из сохранённого расширения', async () => {
    const emptyStd3300 = {...wireRoute, items: [], deviceExtension: {kind: 'STD3300'}}
    persisted = [emptyStd3300]
    open('/routes?node=unit%3A12&route=8')
    await userEvent.click(await screen.findByRole('combobox', {name: 'Маршрут агрегата'}))
    expect(screen.getByRole('option', {name: 'Основной · 0 функц. · STD-3300'})).toBeVisible()
})

test('у каждого вида показывает только его сохранённый прибор', async () => {
    const main = std500Source()
    persisted = [main]
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&route=8')
    const selector = () => screen.getByRole('combobox', {name: 'Маршрут агрегата'})
    await user.click(
        await screen.findByRole('combobox', {name: 'Маршрут агрегата'}, {timeout: 5000}),
    )
    expect(
        screen.getByRole('option', {name: `Основной · ${main.items.length} функц. · STD-500`}),
    ).toBeVisible()
    expect(screen.getByRole('option', {name: 'Специальный · 0 функц.'})).toBeVisible()
    expect(screen.getByRole('option', {name: 'СКЗ · 0 функц.'})).toBeVisible()
    await user.keyboard('{Escape}')

    await act(async () => {
        persisted = [
            main,
            {...wireRoute, id: 9, routeTypeId: 18, targetDeviceTypeCode: 18, items: []},
            {...wireRoute, id: 10, routeTypeId: 19, targetDeviceTypeCode: null, items: []},
        ]
        await queryClient.invalidateQueries({queryKey: queryKeys.routesEditor.list(12, false)})
    })
    await user.click(selector())
    expect(
        screen.getByRole('option', {name: `Основной · ${main.items.length} функц. · STD-500`}),
    ).toBeVisible()
    expect(screen.getByRole('option', {name: 'Специальный · 0 функц. · STD-3300'})).toBeVisible()
    await user.click(screen.getByRole('option', {name: 'СКЗ · 0 функц.'}))
    expect(selector()).toHaveTextContent(/^СКЗ · 0 функц\.$/)
    expect(writes).toHaveLength(0)
}, 15000)

function setScalarRoute() {
    const item = wireRoute.items[0]!
    const standard = {
        fulcrumNo: 1,
        direction: 'Vert',
        inputKind: 'Scalar',
        mode: 'Value',
        units: 'м/с²',
        deviceType: 'FALCON',
        unitChannelNo: 1,
        upperFreq: 1000,
        size: 1,
        avgCount: 1,
        filterFreq: 8,
        sumCoef: 0.25,
        warnLimit: -1.5,
        alarmLimit: 10.5,
    }
    persisted = [
        {
            ...wireRoute,
            targetDeviceTypeCode: null,
            items: [{...item, measurementConfig: {standard}}],
        },
    ]
    return standard
}

test('сохраняет нулевую и очищенную уставки скаляра и показывает их после повторного чтения', async () => {
    const user = userEvent.setup()
    const standard = setScalarRoute()
    open()

    const lower = await screen.findByRole('spinbutton', {name: 'Нижняя уставка'})
    const upper = screen.getByRole('spinbutton', {name: 'Верхняя уставка'})
    expect(lower).toHaveValue(-1.5)
    expect(upper).toHaveValue(10.5)
    await user.clear(lower)
    await user.type(lower, '0')
    await user.clear(upper)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))

    expect(await screen.findByText('Маршрут сохранён.')).toBeVisible()
    expect(writes).toHaveLength(1)
    expect(writes[0]).toMatchObject({
        routeContractVersion: 5,
        measureRoute: {
            items: [
                {
                    id: 81,
                    measurementConfig: {
                        standard: {...standard, warnLimit: 0, alarmLimit: null},
                    },
                },
            ],
        },
    })
    expect(writes[0]).not.toHaveProperty('measureRoute.targetDeviceTypeCode')
    expect(screen.getByRole('spinbutton', {name: 'Нижняя уставка'})).toHaveValue(0)
    expect(screen.getByRole('spinbutton', {name: 'Верхняя уставка'})).toHaveValue(null)
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
})

test('поясняет незавершённый ввод уставок скаляра и блокирует сохранение', async () => {
    const user = userEvent.setup()
    setScalarRoute()
    open()

    const lower = await screen.findByRole('spinbutton', {name: 'Нижняя уставка'})
    const upper = screen.getByRole('spinbutton', {name: 'Верхняя уставка'})
    const save = screen.getByRole('button', {name: 'Сохранить'})
    await user.type(screen.getByRole('textbox', {name: 'Комментарий'}), 'Черновик')
    expect(save).toBeEnabled()

    // Браузер возвращает пустое value для незавершённого числа, например «1e».
    const lowerValidity = vi
        .spyOn((lower as HTMLInputElement).validity, 'badInput', 'get')
        .mockReturnValue(true)
    const upperValidity = vi
        .spyOn((upper as HTMLInputElement).validity, 'badInput', 'get')
        .mockReturnValue(true)
    const message = /введите число/i
    fireEvent.input(lower, {target: {value: ''}})
    expect(screen.getByText(message)).toBeVisible()
    expect(lower).toHaveAccessibleDescription(message)
    expect(upper).not.toHaveAccessibleDescription()

    fireEvent.input(upper, {target: {value: ''}})
    expect(upper).toHaveAccessibleDescription(message)
    expect(upper.getAttribute('aria-describedby')).not.toBe(lower.getAttribute('aria-describedby'))
    expect(save).toBeDisabled()

    lowerValidity.mockRestore()
    await user.type(lower, '-2.5')
    expect(lower).not.toHaveAccessibleDescription()
    expect(upper).toHaveAccessibleDescription(message)
    expect(screen.getByText(message)).toBeVisible()
    expect(save).toBeDisabled()
    expect(writes).toHaveLength(0)

    upperValidity.mockRestore()
    fireEvent.input(upper, {target: {value: ''}})
    expect(upper).toHaveValue(null)
    expect(upper).not.toHaveAccessibleDescription()
    expect(screen.queryByText(message)).not.toBeInTheDocument()
    expect(save).toBeEnabled()
})

test('свежие основные определения заменяют пустой список явным выбором маршрута', async () => {
    persisted = []
    open('/routes?node=unit%3A12')
    await screen.findByText('В маршруте пока нет функций.')
    persisted = [wireRoute, {...wireRoute, id: 9, name: 'Второй основной'}]
    await act(async () => {
        await queryClient.invalidateQueries({queryKey: queryKeys.routesEditor.list(12, false)})
    })
    expect(await screen.findByText('Выберите основной маршрут')).toBeVisible()
    expect(screen.queryByText('Маршрутов пока нет')).not.toBeInTheDocument()
    expect(writes).toEqual([])
})

test('ошибка фонового чтения сохраняет открытый сохранённый основной маршрут', async () => {
    const router = open('/routes?node=unit%3A12')
    await screen.findByRole('button', {name: 'Опора 1'})
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8'),
    )
    readsFail = true
    await act(async () => {
        await queryClient.invalidateQueries({queryKey: queryKeys.routesEditor.list(12, false)})
    })
    expect(await screen.findByText('Не удалось обновить маршруты')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Опора 1'})).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent('Основной')
    expect(writes).toEqual([])
})

test('подтверждает стандартный СТД-500 и сразу сохраняет, отказ не меняет маршрут', async () => {
    persisted = [std500Source()]
    const user = userEvent.setup()
    const source = structuredClone(persisted)
    const fulcrums = vi.spyOn(standardPreviewRepository, 'getFulcrums').mockResolvedValue([1, 3])
    open()
    await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    expect(
        screen.getByRole('dialog', {name: 'Маршрут СТД-500 существует. Заменить?'}),
    ).toHaveAccessibleDescription(
        'Текущий состав маршрута будет заменён стандартным набором функций.',
    )
    await user.click(screen.getByRole('button', {name: 'Оставить текущий'}))
    expect(fulcrums).not.toHaveBeenCalled()
    expect(persisted).toEqual(source)
    expect(writes).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    await screen.findByText('Маршрут сохранён.')
    expect(fulcrums).toHaveBeenCalledExactlyOnceWith(12)
    expect(screen.getByText('Опора 3')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Свернуть Опора 3'})).toHaveAttribute(
        'aria-expanded',
        'true',
    )
    for (const direction of screen.getAllByRole('button', {
        name: /^Раскрыть (Вертикальное|Горизонтальное|Осевое)$/,
    }))
        expect(direction).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', {name: /Си1000(п|о12\.5) · №-/})).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', {name: 'Режим измерения'})).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(screen.queryByText('Не подтверждено сохранение СТД-500.')).not.toBeInTheDocument()
    expect(persisted[0]!.items).toHaveLength(10)
    expect(writes).toHaveLength(1)
})

test('при применении стандартного маршрута заполняет пустое название по агрегату', async () => {
    persisted = [{...std500Source(), name: ''}]
    open()
    await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await userEvent.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await userEvent.click(screen.getByRole('button', {name: 'Применить'}))
    await screen.findByText('Маршрут сохранён.')
    expect(screen.queryByText('Укажите название маршрута.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        /^Основной · \d+ функц\. · STD-500$/,
    )
})

test('кнопка стандартного маршрута вызывает генератор для опор без поля number', async () => {
    persisted = [std500Source()]
    withoutFulcrumNumbers = true
    const user = userEvent.setup()
    open()
    await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    expect(await screen.findByText('Маршрут сохранён.')).toBeVisible()
    expect(screen.getByText('Опора 2')).toBeVisible()
    expect(screen.queryByText('Опора 3')).not.toBeInTheDocument()
    const generated = vi
        .spyOn(diezApi, 'request')
        .mock.calls.filter(([request]) => request.method === 'std500RouteEditorMutationRequest')
    expect(generated).toHaveLength(1)
    expect(generated[0]![0].data).toMatchObject({mutation: {fulcrumNumbers: [1, 2]}})
    expect(writes).toHaveLength(1)
})

test('ошибка чтения опор не меняет текущий маршрут', async () => {
    persisted = [std500Source()]
    const source = structuredClone(persisted)
    const user = userEvent.setup()
    vi.spyOn(standardPreviewRepository, 'getFulcrums').mockRejectedValue(
        new Error('Не удалось прочитать опоры'),
    )
    open()
    await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    await screen.findByText('Не удалось сформировать стандартный маршрут')
    expect(persisted).toEqual(source)
    expect(screen.getByRole('button', {name: 'Отменить изменения'})).toBeDisabled()
    expect(writes).toHaveLength(0)
})

test('редактирует функцию, отменяет и сохраняет с повторным чтением без потери неизвестных полей', async () => {
    const user = userEvent.setup()
    open()
    const frequency = await screen.findByRole('spinbutton', {name: 'Верхняя частота, Гц'})
    expect(frequency).toHaveValue(1000)
    expect(screen.getByText('1 · Вибрация')).toBeVisible()
    await user.clear(frequency)
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await user.type(frequency, '2000')
    await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
    expect(screen.getByRole('spinbutton', {name: 'Верхняя частота, Гц'})).toHaveValue(1000)
    await user.clear(screen.getByRole('spinbutton', {name: 'Верхняя частота, Гц'}))
    await user.type(screen.getByRole('spinbutton', {name: 'Верхняя частота, Гц'}), '4000')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByText('Маршрут сохранён.')).toBeVisible()
    expect(persisted[0]!.items[0]!.measurementConfig.standard.upperFreq).toBe(4000)
    expect(persisted[0]!.items[0]!.measurementConfig.standard.extension).toEqual({
        preserve: [1, 'x'],
    })
    expect(writes).toHaveLength(1)
})

test('защищает черновик при переходе и Back; оставляет его после отказа от перехода', async () => {
    const user = userEvent.setup()
    const router = open()
    await user.type(await screen.findByRole('textbox', {name: 'Комментарий'}), 'Проверить опору')
    const event = new Event('beforeunload', {cancelable: true})
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    await act(async () => {
        await router.navigate('/routes?node=unit%3A13')
    })
    expect(await screen.findByRole('dialog')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Остаться'}))
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Проверить опору')
    await user.click(screen.getByRole('tab', {name: 'Расчётный'}))
    await user.click(screen.getByRole('button', {name: 'Перейти без сохранения'}))
    await waitFor(() => expect(router.state.location.search).toContain('route=18'))
    expect(await screen.findByRole('heading', {name: 'Расчётный маршрут'})).toBeVisible()
    expect(screen.queryByRole('combobox', {name: 'Маршрут агрегата'})).not.toBeInTheDocument()
    expect(screen.queryByText(/диагностическая конфигурация|только для просмотра/i)).toBeNull()
    expect(screen.queryByText('Выберите функцию')).toBeNull()
    await user.click(screen.getByRole('button', {name: 'Раскрыть Вертикальное'}))
    await user.click(screen.getByRole('button', {name: /· №81$/}))
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toBeDisabled()
    await act(async () => {
        await router.navigate(-1)
    })
    await act(async () => {
        await router.navigate(-1)
    })
    expect(await screen.findByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        'Основной',
    )
}, 15_000)

test('добавляет расчётную функцию СТД-510 из направления в дереве маршрута', async () => {
    const user = userEvent.setup()
    const source = structuredClone(wireRoute)
    const first = source.items[0]!
    Object.assign(first.measurementConfig.standard, {
        deviceType: 'STD510',
        input: 'PlugAndPlay',
        units: 'Accel',
        size: 8192,
        unitChannelNo: null,
    })
    source.items.push({...structuredClone(first), id: 82, sortOrder: 1})
    source.items[1]!.measurementConfig.standard.direction = 'Horz'
    const short = {...structuredClone(first), id: 83}
    short.measurementConfig.standard.size = 4096
    source.items.unshift(short, {...structuredClone(first), id: 84})
    source.items.forEach((item, sortOrder) => (item.sortOrder = sortOrder))
    persisted = [{...source, targetDeviceTypeCode: 22}]
    const originalMeasurement = structuredClone(persisted)
    const savedSignal = {
        fulcrumNo: 1,
        direction: 'Vert',
        inputKind: 'Signal',
        mode: 'Ordinary',
        units: 'Accel',
        deviceType: 'STD510',
        input: 'PlugAndPlay',
        upperFreq: 1000,
        size: 8192,
        avgCount: 1,
        filterFreq: 0,
    }
    const savedRoutes: JsonObject[] = [
        {
            id: 19,
            uid: 12,
            name: 'Расчёт насоса  ',
            legacyCalculationReplacement: {family: 'STD510', revision: 'A'.repeat(64)},
            measureRouteId: 8,
            routeContractVersion: 5,
            measureRoute: {id: 8, routeTypeId: 17},
            items: [
                {id: 81, diagnosisConfig: {standard: savedSignal}},
                {id: 82, diagnosisConfig: {standard: {...savedSignal, direction: 'Horz'}}},
            ],
        },
    ]
    let calculations: JsonObject[] = []
    let diagnosticReadsFail = false
    let completeUpdate: (() => void) | undefined
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation(async (request, parse, options) => {
        if (request.method === apiMethods.getCapabilities)
            return parse({
                methods: {[apiMethods.replaceStandardCalculationRoute]: true},
                preserveLegacyCalculationRouteName: true,
                diagnosticRouteEditor: {
                    routeContractVersion: 5,
                    createSupported: true,
                    updateSupported: true,
                    deleteSupported: false,
                    measureRouteWritePerformed: false,
                    deviceIoSupported: false,
                },
            })
        if (request.method === apiMethods.getDiagnosticRoutes) {
            if (diagnosticReadsFail) throw new Error('TIMEOUT')
            return parse(calculations)
        }
        if (request.method === apiMethods.putDiagnosticRouteBundle) {
            const data = request.data as {diagnosticRoute: JsonObject}
            const draft = data.diagnosticRoute
            await new Promise<void>((resolve) => {
                completeUpdate = resolve
            })
            writes.push(draft)
            calculations = [
                {...draft, id: 19, routeContractVersion: 5, measureRoute: {id: 8, routeTypeId: 17}},
            ]
            return parse({
                success: true,
                uid: 12,
                routeContractVersion: 5,
                diagnosticRouteId: 19,
                measureRouteId: 8,
                diagnosticRoutesSaved: 1,
                diagnosticRouteItemsSaved: Array.isArray(draft.items) ? draft.items.length : 0,
                diagnosisConfigItemsSaved: Array.isArray(draft.items) ? draft.items.length : 0,
                measureRoutesSaved: 0,
                measureRouteItemsSaved: 0,
                measureRouteItemsDeleted: 0,
            })
        }
        return fallback(request, parse, options)
    })
    const router = open('/routes?node=unit%3A12&purpose=diagnostic')
    const emptyTree = within(await screen.findByRole('navigation', {name: 'Функции маршрута'}))
    expect(screen.getByRole('heading', {name: 'Расчётный маршрут'})).toBeVisible()
    expect(screen.queryByRole('combobox', {name: 'Маршрут агрегата'})).not.toBeInTheDocument()
    expect(emptyTree.getAllByRole('button')).toHaveLength(1)
    expect(emptyTree.getByRole('button')).toHaveAttribute('aria-current', 'true')
    calculations = savedRoutes
    await act(async () => {
        await queryClient.invalidateQueries({queryKey: queryKeys.routesEditor.list(12, true)})
    })
    await waitFor(() => expect(router.state.location.search).toContain('route=19'))
    const toolbar = within(
        await screen.findByRole('toolbar', {name: 'Действия расчётного маршрута'}),
    )
    const header = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    expect(
        screen.queryByRole('button', {name: 'Создать расчётный маршрут'}),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    let tree = within(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    expect(toolbar.getByRole('button', {name: 'Добавить маршрут опоры'})).toBeDisabled()
    expect(screen.queryByRole('form', {name: 'Добавление функции расчета'})).not.toBeInTheDocument()
    await user.click(tree.getByRole('button', {name: 'Опора 1'}))
    expect(toolbar.getByRole('button', {name: 'Добавить маршрут направления'})).toBeDisabled()
    await user.click(tree.getByRole('button', {name: 'Вертикальное'}))
    const standard = screen.getByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(standard).toBeEnabled())
    const newSize = screen.getByRole('spinbutton', {name: 'Длина реализации:'})
    expect(newSize).toBeEnabled()
    expect(tree.getByRole('button', {name: 'Вертикальное'})).toHaveAttribute('aria-current', 'true')
    expect(screen.queryByRole('combobox', {name: 'Опора'})).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', {name: 'Направление'})).not.toBeInTheDocument()
    expect(
        screen.queryByRole('combobox', {name: 'Исходная функция измерения'}),
    ).not.toBeInTheDocument()
    await user.clear(newSize)
    await user.type(newSize, '16384')
    expect(standard).toBeDisabled()
    await user.click(tree.getByRole('button', {name: 'Свернуть Вертикальное'}))
    expect(tree.getByRole('button', {name: 'Вертикальное'})).toHaveAttribute('aria-current', 'true')
    expect(newSize).toHaveValue(16384)
    await user.click(tree.getByRole('button', {name: 'Раскрыть Вертикальное'}))
    expect(tree.getByRole('button', {name: 'Си1000п · №81'})).toBeVisible()
    await user.click(tree.getByRole('button', {name: 'Свернуть Опора 1'}))
    expect(newSize).toHaveValue(16384)
    await user.click(tree.getByRole('button', {name: 'Раскрыть Опора 1'}))
    readsFail = true
    diagnosticReadsFail = true
    await act(async () => {
        await Promise.all([
            queryClient.invalidateQueries({queryKey: queryKeys.routesEditor.list(12, false)}),
            queryClient.invalidateQueries({queryKey: queryKeys.routesEditor.list(12, true)}),
        ])
    })
    expect(await screen.findByText('Не удалось обновить данные расчётного маршрута')).toBeVisible()
    expect(screen.getByRole('spinbutton', {name: 'Длина реализации:'})).toBe(newSize)
    expect(newSize).toHaveValue(16384)
    readsFail = false
    diagnosticReadsFail = false
    await user.click(screen.getByRole('button', {name: 'Повторить загрузку'}))
    await waitFor(() =>
        expect(
            screen.queryByText('Не удалось обновить данные расчётного маршрута'),
        ).not.toBeInTheDocument(),
    )
    await user.click(toolbar.getByRole('button', {name: 'Добавить функцию расчета'}))
    expect(
        await screen.findByText(/Нет подходящего сигнала в измерительном маршруте/),
    ).toBeVisible()
    expect(newSize).toHaveValue(16384)
    expect(tree.queryByRole('button', {name: /№8[34]$/})).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
    await user.clear(newSize)
    await user.type(newSize, '8192')
    await user.click(toolbar.getByRole('button', {name: 'Добавить функцию расчета'}))
    await waitFor(() =>
        expect(tree.getByRole('button', {name: /№84$/})).toHaveAttribute('aria-current', 'true'),
    )
    await user.click(toolbar.getByRole('button', {name: 'Удалить функцию'}))
    expect(tree.queryByRole('button', {name: /№84$/})).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
    const title = screen.getByRole('heading', {name: 'Расчётный маршрут'})
    expect(screen.queryByRole('combobox', {name: 'Маршрут агрегата'})).not.toBeInTheDocument()
    expect(screen.queryByText('Сохранённая расчётная конфигурация')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Измерения…'})).not.toBeInTheDocument()
    expect(
        screen.queryByRole('button', {name: 'Редактировать расчётный маршрут'}),
    ).not.toBeInTheDocument()
    tree = within(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    expect(tree.queryByRole('checkbox')).not.toBeInTheDocument()
    const expandDirection = tree.queryByRole('button', {name: 'Раскрыть Вертикальное'})
    if (expandDirection) await user.click(expandDirection)
    await user.click(tree.getByRole('button', {name: /№81$/}))
    expect(
        screen.queryAllByText(/Канал агрегата|Приборный контекст|Полная конфигурация|^Адрес:/),
    ).toHaveLength(0)
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте :'})).toHaveValue('Си1000п')
    expect(screen.getByRole('combobox', {name: 'Режим'})).toHaveTextContent('Прямой')
    expect(screen.getByText('Точное значение:')).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Единицы измер.:'})).toHaveTextContent(
        'Ускорение(м/c2)',
    )
    const frequency = screen.getByRole('spinbutton', {name: 'Верхняя частота:'})
    expect(frequency).toBeEnabled()
    expect(header.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Частота фильтра:'})).toBeDisabled()
    expect(
        screen.queryByRole('textbox', {name: 'Название расчётного маршрута'}),
    ).not.toBeInTheDocument()
    const size = screen.getByRole('spinbutton', {name: 'Длина реализации:'})
    await user.clear(size)
    await user.type(size, '4096')
    expect(header.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    expect(screen.getByRole('heading', {name: 'Расчётный маршрут'})).toBe(title)
    await user.click(header.getByRole('button', {name: 'Отменить изменения'}))
    expect(size).toHaveValue(8192)
    expect(header.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(writes).toHaveLength(0)
    const restoredSize = screen.getByRole('spinbutton', {name: 'Длина реализации:'})
    await user.clear(restoredSize)
    await user.type(restoredSize, '4096')
    expect(screen.getByRole('combobox', {name: 'Длина реализации:'})).toHaveTextContent('8192')
    await user.click(screen.getByRole('combobox', {name: 'Единицы измер.:'}))
    await user.click(screen.getByRole('option', {name: 'Перемещение(мкм)'}))
    await user.type(screen.getByRole('textbox', {name: 'Комментарий:'}), 'Настройки расчёта')
    await user.click(tree.getByRole('button', {name: 'Вертикальное'}))
    const secondAdditionSize = screen.getByRole('spinbutton', {name: 'Длина реализации:'})
    await user.clear(secondAdditionSize)
    await user.type(secondAdditionSize, '8192')
    await user.click(toolbar.getByRole('button', {name: 'Добавить функцию расчета'}))
    await waitFor(() => expect(tree.getByRole('button', {name: /№84$/})).toBeVisible())
    const confirmSave = () => screen.getByRole('dialog', {name: 'Сохранить изменения в базе?'})
    await user.click(header.getByRole('button', {name: 'Сохранить'}))
    await user.click(within(confirmSave()).getByRole('button', {name: 'Нет'}))
    expect(completeUpdate).toBeUndefined()
    expect(standard).toBeDisabled()
    await user.click(header.getByRole('button', {name: 'Сохранить'}))
    await user.click(within(confirmSave()).getByRole('button', {name: 'Да'}))
    await waitFor(() => expect(completeUpdate).toBeDefined())
    await act(async () => {
        await router.navigate('/routes?node=unit%3A13')
    })
    expect([...router.state.blockers.values()].some(({state}) => state === 'blocked')).toBe(true)
    await act(async () => {
        completeUpdate!()
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect([...router.state.blockers.values()].some(({state}) => state === 'blocked')).toBe(false)
    expect(writes).toHaveLength(1)
    const update = writes[0] as JsonObject
    expect(update).toMatchObject({
        id: 19,
        measureRouteId: 8,
        name: 'Расчёт насоса  ',
    })
    expect(update.items).toHaveLength(3)
    expect(update.items).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                id: 81,
                diagnosisConfig: expect.objectContaining({
                    standard: expect.objectContaining({
                        size: 4096,
                        units: 'Shift',
                        comment: 'Настройки расчёта',
                    }),
                }),
            }),
            expect.objectContaining({id: 82}),
            expect.objectContaining({id: 84}),
        ]),
    )
    expect(persisted).toEqual(originalMeasurement)
    await user.click(screen.getByRole('tab', {name: 'Измерительный'}))
    expect(router.state.location.search).toContain('route=8')
    expect(router.state.location.search).not.toContain('purpose=diagnostic')
}, 30_000)

test('после неопределённого результата сохраняет черновик и не отправляет запись повторно', async () => {
    writeFails = true
    const user = userEvent.setup()
    open()
    await user.type(await screen.findByRole('textbox', {name: 'Комментарий'}), 'Оставить')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByText(/Сохранение не подтверждено/)).toBeVisible()
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Оставить')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(writes).toHaveLength(1)
})

const neighbor = {
    ...wireRoute,
    id: 9,
    routeTypeId: 18,
    name: 'Специальный',
    items: [{...wireRoute.items[0]!, id: 91}],
}

test('после потери ответа читает записанный маршрут по ID без повтора и сохраняет соседний вид', async () => {
    persisted.unshift(structuredClone(neighbor))
    const spy = vi.spyOn(diezApi, 'request')
    const previous = spy.getMockImplementation()!
    spy.mockImplementation(async (request, parse, options) => {
        const result = await previous(request, parse, options)
        if (request.method === apiMethods.putMeasureRoute) throw new Error('TIMEOUT')
        return result
    })
    const user = userEvent.setup()
    open()
    const frequency = await screen.findByRole('spinbutton', {name: 'Верхняя частота, Гц'})
    fireEvent.change(frequency, {target: {value: '4000'}})
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    const reload = await screen.findByRole('button', {name: 'Загрузить сохранённую версию'})
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(writes).toEqual([
        expect.objectContaining({measureRoute: expect.objectContaining({id: 8})}),
    ])
    persisted.reverse()
    await user.click(reload)
    await user.click(await screen.findByRole('button', {name: 'Загрузить и заменить'}))
    expect(await screen.findByText('Данные обновлены.')).toBeVisible()
    expect(screen.getByRole('spinbutton', {name: 'Верхняя частота, Гц'})).toHaveValue(4000)
    const rows = queryClient.getQueryData<MeasureRoute[]>(queryKeys.routesEditor.list(12, false))
    expect(rows?.find((row) => row.id === 9)?.raw).toEqual(neighbor)
    expect(persisted.find((row) => row.id === 9)).toEqual(neighbor)
    expect(writes).toHaveLength(1)
})

test.each([
    ['STD500', 21, false],
    ['STD500', 21, true],
    ['STD510', 22, false],
    ['STD510', 22, true],
    ['STD3300', 18, false],
    ['STD3300', 18, true],
    ['FALCON', 16, false],
    ['FALCON', 16, true],
] as const)(
    '%s (код %i) удаляет только выбранный маршрут с диагностическими связями, ответ потерян %s',
    async (family, code, lost) => {
        const user = userEvent.setup()
        const target = {
            ...(family === 'STD500' ? std500Source() : structuredClone(wireRoute)),
            targetDeviceTypeCode: code,
        }
        for (const item of target.items) item.measurementConfig.standard.deviceType = family
        persisted = [structuredClone(neighbor), target]
        const {apply, verify} = mockLinkedRouteDelete(
            target,
            () => {
                persisted = persisted.filter((row) => row.id !== target.id)
            },
            () => persisted.filter((row) => row.id === target.id),
            lost,
        )
        const router = open()
        fireEvent.contextMenu(await screen.findByRole('button', {name: 'Опора 1'}))
        await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
        const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
        expect(dialog.getByText(/Диагностические маршруты: 18/)).toBeVisible()
        expect(apply).not.toHaveBeenCalled()
        await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
        if (lost) await user.click(await screen.findByRole('button', {name: 'Проверить удаление'}))
        const partial = /Результат удаления подтверждён не полностью/
        const success = 'Маршрут удалён.'
        expect(await screen.findByText(lost ? partial : success)).toBeVisible()
        expect(screen.queryByText(lost ? success : partial)).toBeNull()
        await waitFor(() =>
            expect(new URLSearchParams(router.state.location.search).has('route')).toBe(false),
        )
        const rows = queryClient.getQueryData<MeasureRoute[]>(
            queryKeys.routesEditor.list(12, false),
        )
        expect(rows?.map((row) => row.raw)).toEqual([neighbor])
        expect(apply).toHaveBeenCalledTimes(1)
        expect(verify).toHaveBeenCalledTimes(1)
        expect(writes).toHaveLength(0)
    },
)

test('показывает пустое состояние и восстанавливается после ошибки загрузки', async () => {
    readsFail = true
    const user = userEvent.setup()
    open()
    expect(await screen.findByText('Не удалось загрузить маршруты')).toBeVisible()
    readsFail = false
    persisted = []
    await user.click(screen.getByRole('button', {name: 'Повторить загрузку'}))
    expect(await screen.findByText('Маршрутов пока нет')).toBeVisible()
})

test('не выполняет запись непрозрачного приборного снимка', async () => {
    persisted = [{...wireRoute, deviceSnapshot: {opaque: true}} as unknown as typeof wireRoute]
    open()
    expect(await screen.findByRole('textbox', {name: 'Комментарий'})).toBeDisabled()
    expect(screen.queryByText('Редактирование маршрута недоступно')).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
})

test('показывает неподдерживаемый вид данных функции без плашки редактирования', async () => {
    persisted[0]!.items[0]!.measurementConfig.standard.inputKind = 'Unsupported'
    open()

    expect(await screen.findByRole('textbox', {name: 'Комментарий'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(screen.queryByText('Редактирование маршрута недоступно')).not.toBeInTheDocument()
    expect(screen.queryByText('Вид данных функции не поддерживается редактором.')).toBeNull()
    expect(writes).toHaveLength(0)
})

test('фоновая ошибка чтения не размонтирует редактор с черновиком', async () => {
    const user = userEvent.setup()
    open()
    await user.type(await screen.findByRole('textbox', {name: 'Комментарий'}), 'Не потерять')
    readsFail = true
    await act(() =>
        queryClient.invalidateQueries({queryKey: queryKeys.routesEditor.list(12, false)}),
    )
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Не потерять')
    expect(await screen.findByText('Не удалось обновить маршруты')).toBeVisible()
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Не потерять')
})

test('исчезновение маршрута из свежего списка не уничтожает локальные изменения', async () => {
    const user = userEvent.setup()
    open()
    await user.type(await screen.findByRole('textbox', {name: 'Комментарий'}), 'Не потерять')
    persisted = []
    await act(() =>
        queryClient.invalidateQueries({queryKey: queryKeys.routesEditor.list(12, false)}),
    )
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Не потерять')
    expect(await screen.findByText('Маршрут отсутствует в свежем списке')).toBeVisible()
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Не потерять')
})

test('позволяет создать другой маршрут при наличии сохранённого', async () => {
    open()
    await screen.findByRole('textbox', {name: 'Комментарий'})
    await userEvent.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
    await userEvent.click(screen.getByRole('option', {name: /Специальный/}))
    expect(await screen.findByText('В маршруте пока нет функций.')).toBeVisible()
    expect(writes).toHaveLength(0)
})

test('пустой СТД-3300 объясняет ограничение стандарта и опоры без записи', async () => {
    persisted = [{...wireRoute, targetDeviceTypeCode: 18, items: []}]
    open()
    const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    expect(standard).toBeDisabled()
    expect(
        await screen.findByText(
            /Автоматическое заполнение этого маршрута СТД-3300 пока недоступно./,
        ),
    ).toBeVisible()
    const add = screen.getByRole('button', {name: 'Добавить опору'})
    expect(add).toBeEnabled()
    await userEvent.click(add)
    expect(
        await screen.findByText('Добавление опоры в пустой маршрут СТД-3300 пока недоступно.'),
    ).toBeVisible()
    expect(
        screen.getByText('Перед добавлением опор нужно сохранить настройки маршрута.'),
    ).toBeVisible()
    expect(writes).toHaveLength(0)
})

test('выбор нового семейства не создаёт временный редактор СТД-500', async () => {
    persisted = []
    const user = userEvent.setup()
    const router = open('/data-import?mode=receive&node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(
        await screen.findByRole('option', {
            name: analyzerFamily === 'STD500' ? 'СТД-500' : 'СТД-3300',
        }),
    )
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await screen.findByText('В маршруте пока нет функций.')
    analyzerFamily = 'STD3300'
    await act(async () => {
        await queryClient.invalidateQueries({queryKey: queryKeys.applicationAnalyzers})
    })
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled(),
    )
    expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull()
    await screen.findByRole('combobox', {name: 'Маршрут агрегата'})
    expect(screen.queryByRole('combobox', {name: 'Модель прибора'})).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
    expect(
        vi
            .spyOn(diezApi, 'request')
            .mock.calls.some(([row]) => row.method === apiMethods.std500RouteEditorMutationRequest),
    ).toBe(false)
}, 15_000)

test('включает сохранённую функцию при записи маршрута без флажка в редакторе', async () => {
    const user = userEvent.setup()
    persisted = [{...wireRoute, items: wireRoute.items.map((item) => ({...item, enabled: false}))}]
    open()
    await screen.findByRole('textbox', {name: 'Комментарий'})
    expect(
        screen.queryByRole('checkbox', {name: 'Функция включена в маршрут'}),
    ).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
    const save = screen.getByRole('button', {name: 'Сохранить'})
    expect(save).toBeEnabled()
    await user.click(save)
    expect(await screen.findByText('Маршрут сохранён.')).toBeVisible()
    expect(persisted[0]!.items[0]!.enabled).toBe(true)
    expect(screen.queryByText('выключена')).not.toBeInTheDocument()
})

test('несуществующий маршрут в ссылке позволяет выбрать сохранённый маршрут', async () => {
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&route=999')
    expect(await screen.findByText('Маршрут из ссылки не найден')).toBeVisible()
    await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
    await user.click(screen.getByRole('option', {name: 'Основной · 1 функц. · FALCON'}))
    expect(await screen.findByRole('button', {name: 'Опора 1'})).toBeVisible()
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    expect(writes).toHaveLength(0)
})

test('загрузка серверной версии требует подтверждения и позволяет оставить изменения', async () => {
    writeFails = true
    const user = userEvent.setup()
    open()
    await user.type(await screen.findByRole('textbox', {name: 'Комментарий'}), 'Черновик')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await user.click(await screen.findByRole('button', {name: 'Загрузить сохранённую версию'}))
    expect(await screen.findByRole('dialog', {name: 'Загрузить сохранённую версию?'})).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Оставить изменения'}))
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Черновик')
    await user.click(screen.getByRole('button', {name: 'Загрузить сохранённую версию'}))
    await user.click(screen.getByRole('button', {name: 'Загрузить и заменить'}))
    await waitFor(() => expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue(''))
    expect(writes).toHaveLength(1)
})

test('сворачивание веток дерева сохраняет открытую функцию и черновик', async () => {
    const user = userEvent.setup()
    open()
    await user.type(await screen.findByRole('textbox', {name: 'Комментарий'}), 'Черновик')
    const point = screen.getByRole('button', {name: 'Свернуть Опора 1'})
    expect(point).toHaveAttribute('aria-expanded', 'true')
    expect(point).toHaveClass('[&[aria-expanded=false]>svg]:-rotate-90')
    await user.click(point)
    expect(point).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', {name: 'Си1000п · №81'})).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Черновик')
    await user.click(point)
    const direction = screen.getByRole('button', {name: 'Свернуть Вертикальное'})
    expect(direction).toHaveClass('[&[aria-expanded=false]>svg]:-rotate-90')
    await user.click(direction)
    expect(direction).toHaveAttribute('aria-expanded', 'false')
    await user.click(direction)
    expect(screen.getByRole('button', {name: 'Си1000п · №81'})).toHaveAttribute(
        'aria-current',
        'true',
    )
    expect(writes).toHaveLength(0)
})

test('переименовывает маршрут через диалог, оставляя запись на явное сохранение', async () => {
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', {name: 'Переименовать маршрут'}))
    const name = screen.getByRole('textbox', {name: 'Название маршрута'})
    await user.clear(name)
    await user.type(name, 'Обход насоса')
    await user.click(screen.getByRole('button', {name: 'Готово'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        /^Основной · 1 функц\. · FALCON$/,
    )
    expect(writes).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByText('Маршрут сохранён.')).toBeVisible()
    expect(persisted[0]!.name).toBe('Обход насоса')
}, 15_000)

test('не создаёт автоматически маршрут без подтверждения серверной идентичности', async () => {
    persisted = []
    identitySupported = false
    const router = open('/routes?node=unit%3A12')
    expect(await screen.findByText('В маршруте пока нет функций.')).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Новый маршрут'})).not.toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull()
    expect(
        vi
            .spyOn(diezApi, 'request')
            .mock.calls.some(
                ([request]) => request.method === apiMethods.std500RouteEditorMutationRequest,
            ),
    ).toBe(false)
    expect(writes).toHaveLength(0)
})

test('после расчётного маршрута возвращает последний выбранный измерительный маршрут', async () => {
    persisted = [
        structuredClone(wireRoute),
        {...structuredClone(wireRoute), id: 9, name: 'Специальный', routeTypeId: 18},
    ]
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&route=9')
    await screen.findByRole('tab', {name: 'Расчётный'})
    await waitFor(() => expect(localStorage.getItem('diez:measure-route:1:12')).toBe('9'))
    await user.click(screen.getByRole('tab', {name: 'Расчётный'}))
    await waitFor(() => expect(router.state.location.search).toContain('purpose=diagnostic'))
    await user.click(screen.getByRole('tab', {name: 'Измерительный'}))
    await waitFor(() => expect(router.state.location.search).toContain('route=9'))
})

test.each(['СТД-500', 'СТД-510'])(
    'из специального маршрута предлагает стандарт %s для «Основного» и записывает его после подтверждения',
    async (family) => {
        const std510 = family === 'СТД-510'
        const source = std510 ? std510Source() : std500Source()
        const method = std510
            ? apiMethods.createStd510StandardCalculationRoute
            : apiMethods.createStd500StandardCalculationRoute
        persisted = [source, {...source, id: 9, name: 'Другой', routeTypeId: 18}]
        const user = userEvent.setup()
        const requestSpy = vi.spyOn(diezApi, 'request')
        const original = requestSpy.getMockImplementation()!
        let created = false
        requestSpy.mockImplementation(async (request, parse, options) => {
            if (request.method === apiMethods.getCapabilities)
                return parse({methods: {[method]: true}})
            if (request.method === method) {
                created = true
                return parse({uid: 12, measureRouteId: 8, diagnosticRouteId: 22, created: true})
            }
            if (request.method === apiMethods.getDiagnosticRoutes)
                return parse(
                    created
                        ? [
                              {
                                  id: 22,
                                  uid: 12,
                                  name: 'Стандартный расчёт',
                                  measureRouteId: 8,
                                  ...(std510
                                      ? {std510CalculationStandard: true}
                                      : {std500CalculationStandard: true}),
                                  routeContractVersion: 5,
                                  items: [
                                      {
                                          id: 701,
                                          diagnosisConfig: {
                                              standard: {
                                                  deviceType: 'AudioCard',
                                                  inputKind: 'Spectrum',
                                                  mode: 'Ordinary',
                                                  units: 'Accel',
                                                  upperFreq: 1000,
                                                  size: 1600,
                                                  avgCount: 4,
                                                  fulcrumNo: 1,
                                                  direction: 'Vert',
                                              },
                                          },
                                      },
                                  ],
                              },
                          ]
                        : [],
                )
            return original(request, parse, options)
        })
        const router = open('/routes?node=unit%3A12&route=9')
        await waitFor(() => expect(localStorage.getItem('diez:measure-route:1:12')).toBe('9'))
        const openCalculation = async () => {
            await user.click(await screen.findByRole('tab', {name: 'Расчётный'}))
            return within(
                await screen.findByRole('dialog', {name: 'Маршрут расчёта отсутствует. Создать?'}),
            )
        }
        const prompt = await openCalculation()
        await user.click(prompt.getByRole('button', {name: 'Нет'}))
        expect(created).toBe(false)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
        const fromToolbar = within(
            await screen.findByRole('dialog', {name: 'Маршрут расчёта отсутствует. Создать?'}),
        )
        expect(requestSpy.mock.calls.some(([request]) => request.method === method)).toBe(false)
        await user.click(fromToolbar.getByRole('button', {name: 'Да'}))
        await waitFor(() => expect(router.state.location.search).toContain('route=22'))
        await user.click(await screen.findByRole('button', {name: 'Раскрыть Вертикальное'}))
        await user.click(await screen.findByRole('button', {name: /№701/}))
        expect(
            screen.getByRole('spinbutton', {
                name: std510 ? 'Верхняя частота:' : 'Верхняя частота, Гц',
            }),
        ).toHaveValue(1000)
        expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toHaveTextContent('Прямой')
        expect(await screen.findByRole('heading', {name: 'Расчётный маршрут'})).toBeVisible()
        expect(screen.queryByRole('combobox', {name: 'Маршрут агрегата'})).not.toBeInTheDocument()
        expect(screen.queryByText('Стандартный расчёт')).not.toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(
            requestSpy.mock.calls.find(([request]) => request.method === method)?.[0].data,
        ).toEqual({uid: 12, measureRouteId: 8})
        expect(requestSpy.mock.calls.filter(([request]) => request.method === method)).toHaveLength(
            1,
        )
    },
)

test.each([
    ['СТД-500', std500Source],
    ['СТД-510', std510Source],
] as const)(
    'оставляет сохранённый расчёт %s для «СКЗ» доступным по ссылке только для просмотра',
    async (family, source) => {
        persisted = [source(), {...source(), id: 9, routeTypeId: 19}]
        const request = vi.spyOn(diezApi, 'request')
        const fallback = request.getMockImplementation()!
        request.mockImplementation(async (command, parse, options) => {
            if (command.method === apiMethods.getDiagnosticRoutes)
                return parse([
                    {
                        id: 22,
                        uid: 12,
                        name: 'Сохранённый расчёт для СКЗ',
                        measureRouteId: 9,
                        measureRoute: {id: 9, routeTypeId: 19},
                        routeContractVersion: 5,
                        ...(family === 'СТД-510'
                            ? {std510CalculationStandard: true}
                            : {std500CalculationStandard: true}),
                        items: [
                            {
                                id: 701,
                                diagnosisConfig: {
                                    standard: {
                                        deviceType: 'AudioCard',
                                        inputKind: 'Spectrum',
                                        mode: 'Ordinary',
                                        units: 'Accel',
                                        upperFreq: 1000,
                                        size: 1600,
                                        avgCount: 4,
                                        fulcrumNo: 1,
                                        direction: 'Vert',
                                    },
                                },
                            },
                        ],
                    },
                ])
            return fallback(command, parse, options)
        })
        open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
        const field = await screen.findByRole('spinbutton', {
            name: family === 'СТД-510' ? 'Верхняя частота:' : 'Верхняя частота, Гц',
        })
        expect(field).toHaveValue(1000)
        expect(field).toBeDisabled()
        expect(screen.getByRole('button', {name: 'Удалить функцию'})).toBeDisabled()
    },
)

function openStd510CalculationWithoutRememberedMeasure(ambiguous = false) {
    persisted = [
        std500Source(),
        {...std510Source(), id: 9},
        {...std510Source(), id: 11, routeTypeId: 18},
    ]
    if (ambiguous) persisted.push({...std510Source(), id: 10})
    localStorage.setItem(
        'diez.workspace.1.analyzer',
        JSON.stringify({
            id: 'type:22',
            name: 'СТД-510',
            model: 'СТД-510',
            deviceType: 'STD510',
            deviceTypeCode: 22,
        }),
    )
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    let created = false
    request.mockImplementation(async (command, parse, options) => {
        if (
            command.method === apiMethods.getDevices &&
            (command.data as {scope?: string})?.scope === 'types'
        )
            return parse([
                {
                    deviceTypeCode: 22,
                    deviceType: 'STD510',
                    displayName: 'СТД-510',
                    runtimeModelId: null,
                },
            ])
        if (command.method === apiMethods.getCapabilities)
            return parse({methods: {[apiMethods.createStd510StandardCalculationRoute]: true}})
        if (command.method === apiMethods.createStd510StandardCalculationRoute) {
            created = true
            return parse({uid: 12, measureRouteId: 9, diagnosticRouteId: 22, created: true})
        }
        if (command.method === apiMethods.getDiagnosticRoutes)
            return parse([
                {
                    id: 20,
                    uid: 12,
                    name: 'Другой прибор',
                    measureRouteId: 8,
                    routeContractVersion: 5,
                    std500CalculationStandard: true,
                    items: [],
                },
                {
                    id: 21,
                    uid: 12,
                    name: 'Прежний специальный',
                    measureRouteId: 11,
                    routeContractVersion: 5,
                    std510CalculationStandard: true,
                    items: [],
                },
                {
                    id: 26,
                    uid: 12,
                    name: 'Диагностика агрегата',
                    measureRouteId: 11,
                    routeContractVersion: 5,
                    items: [
                        {
                            id: 703,
                            diagnosisConfig: {
                                standard: {
                                    direction: 'Vert',
                                    fulcrumNo: 1,
                                    inputKind: 'Spectrum',
                                    deviceType: 'AudioCard',
                                },
                            },
                        },
                    ],
                },
                ...(ambiguous
                    ? [
                          {
                              id: 28,
                              uid: 12,
                              name: 'Расчёт второго основного',
                              measureRouteId: 10,
                              routeContractVersion: 5,
                              std510CalculationStandard: true,
                              items: [],
                          },
                      ]
                    : []),
                ...(created
                    ? [
                          {
                              id: 22,
                              uid: 12,
                              name: 'Новый расчёт',
                              measureRouteId: 9,
                              routeContractVersion: 5,
                              std510CalculationStandard: true,
                              items: [
                                  {
                                      id: 702,
                                      diagnosisConfig: {
                                          standard: {direction: 'Vert', fulcrumNo: 1},
                                      },
                                  },
                              ],
                          },
                      ]
                    : []),
            ])
        return fallback(command, parse, options)
    })
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic')
    return {request, router, user}
}

test('использует «Основной» выбранного СТД-510 при прямом входе в расчёт', async () => {
    const {request, router, user} = openStd510CalculationWithoutRememberedMeasure()
    const prompt = await screen.findByRole('dialog', {
        name: 'Маршрут расчёта отсутствует. Создать?',
    })
    await user.click(within(prompt).getByRole('button', {name: 'Да'}))
    await waitFor(() => expect(router.state.location.search).toContain('route=22'))
    expect(
        request.mock.calls.some(
            ([command]) =>
                command.method === apiMethods.createStd510StandardCalculationRoute &&
                (command.data as {measureRouteId: number}).measureRouteId === 9,
        ),
    ).toBe(true)
    await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
    expect(screen.getByRole('option', {name: 'Другой прибор · СТД-500'})).toBeVisible()
    expect(screen.getByRole('option', {name: /Диагностика агрегата/})).toBeVisible()
    expect(
        screen.queryByRole('option', {name: 'Прежний специальный · СТД-510'}),
    ).not.toBeInTheDocument()
})

test('не предлагает создать расчёт СТД-510 при прямом входе с двумя «Основными»', async () => {
    const {user} = openStd510CalculationWithoutRememberedMeasure(true)
    await waitFor(() =>
        expect(queryClient.getQueryData(queryKeys.routesEditor.list(12, false))).toBeDefined(),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Стандартный маршрут'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
    expect(screen.getByRole('option', {name: 'Расчёт второго основного · СТД-510'})).toBeVisible()
})

test.each([
    ['СТД-500', std500Source],
    ['СТД-510', std510Source],
] as const)(
    'не предлагает создать стандарт %s без поддержки на сервере',
    async (family, source) => {
        persisted = [source()]
        localStorage.setItem('diez:measure-route:1:12', '8')
        const request = vi.spyOn(diezApi, 'request')
        const fallback = request.getMockImplementation()!
        request.mockImplementation(async (command, parse, options) => {
            if (command.method === apiMethods.getCapabilities) return parse({methods: {}})
            if (command.method === apiMethods.getDiagnosticRoutes) return parse([])
            return fallback(command, parse, options)
        })
        open('/routes?node=unit%3A12&purpose=diagnostic')
        expect(
            await screen.findByText(`Создание расчётного маршрута ${family} недоступно на сервере`),
        ).toBeVisible()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Стандартный маршрут'})).not.toBeInTheDocument()
    },
)

test('открывает расчётный маршрут связанный с выбранным измерительным', async () => {
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&route=8')
    await screen.findByRole('tab', {name: 'Расчётный'})
    await waitFor(() => expect(localStorage.getItem('diez:measure-route:1:12')).toBe('8'))
    await user.click(screen.getByRole('tab', {name: 'Расчётный'}))
    await waitFor(() => expect(router.state.location.search).toContain('route=18'))
    expect(screen.queryByRole('button', {name: 'Создать маршрут'})).not.toBeInTheDocument()
})

test('открывает для редактирования сохранённый расчётный маршрут STD-500', async () => {
    persisted = [std500Source()]
    const source = persisted[0]!.items[0]!
    const config = source.measurementConfig.standard
    const requestSpy = vi.spyOn(diezApi, 'request')
    const original = requestSpy.getMockImplementation()!
    requestSpy.mockImplementation(async (request, parse, options) => {
        if (request.method === apiMethods.getDiagnosticRoutes)
            return parse([
                {
                    id: 18,
                    uid: 12,
                    name: 'Расчёт STD-500',
                    measureRouteId: 8,
                    measureRoute: {id: 8, routeTypeId: 17},
                    routeContractVersion: 5,
                    items: [
                        {
                            id: source.id,
                            diagnosisConfig: {
                                standard: {
                                    mode: config.mode,
                                    size: config.size,
                                    input: config.input,
                                    units: config.units,
                                    direction: config.direction,
                                    fulcrumNo: config.fulcrumNo,
                                    inputKind: config.inputKind,
                                    upperFreq: config.upperFreq,
                                    deviceType: config.deviceType,
                                    filterFreq: config.filterFreq,
                                    avgCount: config.avgCount,
                                },
                            },
                        },
                    ],
                },
            ])
        if (request.method === apiMethods.getCapabilities)
            return parse({
                diagnosticRouteEditor: {
                    routeContractVersion: 5,
                    updateSupported: true,
                    measureRouteWritePerformed: false,
                    deviceIoSupported: false,
                },
            })
        return original(request, parse, options)
    })
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&route=8')
    await screen.findByRole('tab', {name: 'Расчётный'})
    await waitFor(() => expect(localStorage.getItem('diez:measure-route:1:12')).toBe('8'))
    await user.click(screen.getByRole('tab', {name: 'Расчётный'}))
    expect(await screen.findByRole('toolbar', {name: 'Действия расчётного маршрута'})).toBeVisible()
    expect(screen.getByRole('heading', {name: 'Расчётный маршрут'})).toBeVisible()
    expect(
        screen.queryByText(/Связанные измерительные сигналы.*недоступны/),
    ).not.toBeInTheDocument()
})

test.each([
    {family: 'СТД-500', addSignal: false},
    {family: 'СТД-500', addSignal: true},
    {family: 'СТД-510', addSignal: true},
])(
    'сохраняет изменения и удаление выбранной функции DiesSP, прибор $family, добавление сигнала $addSignal',
    async ({family, addSignal}) => {
        const std510 = family === 'СТД-510'
        const sizeLabel = std510 ? 'Длина реализации:' : 'Длина реализации'
        const avgLabel = std510 ? 'Число усреднений:' : 'Число усреднений'
        const editMethod = std510
            ? apiMethods.editStd510CalculationFunction
            : apiMethods.editStd500CalculationFunction
        const deleteMethod = std510
            ? apiMethods.deleteStd510CalculationFunction
            : apiMethods.deleteStd500CalculationFunction
        const createMethod = std510
            ? apiMethods.createStd510StandardCalculationRoute
            : apiMethods.createStd500StandardCalculationRoute
        persisted = [std510 ? std510Source() : std500Source()]
        const identity = {uid: 12, measureRouteId: 8, diagnosticRouteId: 22, itemId: 701}
        let removed = false
        let sourceId: number | null = null
        const initial = {
            standard: {
                direction: 'Vert',
                fulcrumNo: 1,
                input: 'Lin',
                mode: 'Ordinary',
                size: 1600,
                units: 'Accel',
                upperFreq: 1000,
                filterFreq: 0,
                avgCount: 4,
                deviceType: 'AudioCard',
                inputKind: 'Spectrum',
                frequencyBand: 'Low',
            },
        }
        let stored = structuredClone(initial)
        const spy = vi.spyOn(diezApi, 'request')
        const fallback = spy.getMockImplementation()!
        const mutations: string[] = []
        spy.mockImplementation(async (request, parse, options) => {
            if (request.method === apiMethods.getCapabilities)
                return parse({methods: {[createMethod]: true}})
            if (request.method === apiMethods.getDiagnosticRoutes)
                return parse(
                    removed
                        ? []
                        : [
                              {
                                  id: 22,
                                  uid: 12,
                                  name: 'Маршрут расчета',
                                  measureRouteId: 8,
                                  ...(std510
                                      ? {std510CalculationStandard: true}
                                      : {std500CalculationStandard: true}),
                                  routeContractVersion: 5,
                                  items: [
                                      {
                                          id: 701,
                                          diagnosisConfig: stored,
                                          sourceMeasureItemId: sourceId,
                                      },
                                  ],
                              },
                          ],
                )
            if (request.method === editMethod) {
                mutations.push('edit')
                const data = request.data as {
                    allowUncovered?: boolean
                    addCoveringSignal?: boolean
                    diagnosisConfig: typeof stored
                }
                if (!data.allowUncovered && !data.addCoveringSignal)
                    return parse({
                        ...identity,
                        status: 'uncovered',
                        routeDeleted: false,
                        canAddSignal: addSignal,
                        ...(addSignal ? {} : {reason: 'MEASURE_ROUTE_INCOMPATIBLE'}),
                        requiredFrequency: 1000,
                        requiredDuration: 2,
                    })
                if (data.addCoveringSignal) {
                    sourceId = 901
                    const source = persisted[0]!
                    source.items.push({...source.items[0]!, id: sourceId})
                }
                stored = data.diagnosisConfig
                return parse({
                    ...identity,
                    status: 'saved',
                    routeDeleted: false,
                    diagnosisConfig: stored,
                    sourceMeasureItemId: sourceId,
                })
            }
            if (request.method === deleteMethod) {
                mutations.push('delete')
                removed = true
                return parse({...identity, status: 'deleted', routeDeleted: true})
            }
            return fallback(request, parse, options)
        })
        const user = userEvent.setup()
        const save = async () => {
            await user.click(screen.getByRole('button', {name: 'Сохранить'}))
            const confirmation = await screen.findByRole('dialog', {
                name: 'Сохранить изменения в базе?',
            })
            await user.click(within(confirmation).getByRole('button', {name: 'Да'}))
        }
        open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
        const field = await screen.findByRole('spinbutton', {name: sizeLabel})
        fireEvent.change(field, {target: {value: '3200'}})
        expect(mutations).toEqual([])
        await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
        expect(field).toHaveValue(1600)
        fireEvent.change(field, {target: {value: '3200'}})
        fireEvent.change(screen.getByRole('spinbutton', {name: avgLabel}), {
            target: {value: '3'},
        })
        await save()
        const confirm = within(
            await screen.findByRole('dialog', {name: 'Нет подходящего измерительного сигнала'}),
        )
        expect(Boolean(confirm.queryByText(/не соответствует текущей конфигурации агрегата/))).toBe(
            !addSignal,
        )
        expect(Boolean(confirm.queryByRole('button', {name: 'Добавить сигнал и сохранить'}))).toBe(
            addSignal,
        )
        expect(stored.standard.size).toBe(1600)
        await user.click(confirm.getByRole('button', {name: 'Отмена'}))
        expect(stored.standard.size).toBe(1600)
        await save()
        await user.click(
            await screen.findByRole('button', {
                name: addSignal ? 'Добавить сигнал и сохранить' : 'Сохранить без привязки',
            }),
        )
        await waitFor(() => expect(stored.standard.avgCount).toBe(3))
        await waitFor(() => expect(stored.standard.size).toBe(3200))
        const remove = screen.getByRole('button', {name: 'Удалить функцию'})
        await user.click(remove)
        expect(
            await screen.findByText(
                'При сохранении будет удалена последняя функция и расчётный маршрут.',
            ),
        ).toBeVisible()
        expect(removed).toBe(false)
        await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
        expect(await screen.findByRole('spinbutton', {name: sizeLabel})).toHaveValue(3200)
        await user.click(remove)
        await save()
        await waitFor(() => expect(removed).toBe(true))
        await waitFor(() =>
            expect(screen.queryByRole('spinbutton', {name: sizeLabel})).not.toBeInTheDocument(),
        )
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await user.click(await screen.findByRole('button', {name: 'Стандартный маршрут'}))
        const fromToolbar = await screen.findByRole('dialog', {
            name: 'Маршрут расчёта отсутствует. Создать?',
        })
        await user.click(within(fromToolbar).getByRole('button', {name: 'Нет'}))
        await user.click(screen.getByRole('tab', {name: 'Измерительный'}))
        await user.click(await screen.findByRole('tab', {name: 'Расчётный'}))
        expect(
            await screen.findByRole('dialog', {name: 'Маршрут расчёта отсутствует. Создать?'}),
        ).toBeVisible()
        expect(mutations).toEqual(['edit', 'edit', 'edit', 'delete'])
        expect(sourceId).toBe(addSignal ? 901 : null)
        const edits = spy.mock.calls.filter(([r]) => r.method === editMethod)
        expect(edits[0]![0].data).toMatchObject({...identity, expectedDiagnosisConfig: initial})
        expect(
            spy.mock.calls.filter(
                ([r]) => r.method === apiMethods.getDiagnosticRoutes && 'ids' in (r.data as object),
            ).length,
        ).toBeGreaterThanOrEqual(2)
    },
)

test.each([
    [
        'СТД-500',
        21,
        'STD500',
        'std500CalculationStandard',
        apiMethods.deleteStd500CalculationFunctions,
    ],
    ['СТД-510', 22, 'STD510', 'std510CalculationStandard', apiMethods.saveStd510CalculationChanges],
    [
        'СТД-3300',
        18,
        'STD3300',
        'std3300CalculationStandard',
        apiMethods.saveStd3300CalculationFunctionChanges,
    ],
    [
        'Falcon',
        16,
        'Falcon',
        'falconCalculationStandard',
        apiMethods.saveFalconCalculationFunctionChanges,
    ],
] as const)(
    '%s удаляет опору и направление через контекстное меню при сохранении',
    async (family, targetDeviceTypeCode, deviceType, standardFlag, method) => {
        persisted = [{...structuredClone(wireRoute), targetDeviceTypeCode}]
        persisted[0]!.items[0]!.measurementConfig.standard.deviceType = deviceType
        const identity = {uid: 12, measureRouteId: 8, diagnosticRouteId: 22}
        const config = {
            deviceType: 'AudioCard',
            inputKind: 'Spectrum',
            mode: 'Ordinary',
            units: 'Accel',
            input: 'Lin',
            upperFreq: 1000,
            filterFreq: 0,
            size: 1600,
            avgCount: 4,
            frequencyBand: 'Low',
        }
        const initial = [
            {id: 701, fulcrumNo: 1, direction: 'Vert'},
            {id: 702, fulcrumNo: 1, direction: 'Vert'},
            {id: 703, fulcrumNo: 1, direction: 'Horz'},
            {id: 704, fulcrumNo: 2, direction: 'Horz'},
            {id: 705, fulcrumNo: 2, direction: 'Axial'},
            {id: 706, fulcrumNo: 1, direction: 'Horz'},
        ].map(({id, ...address}) => ({
            id,
            diagnosisConfig: {standard: {...config, ...address}},
            sourceMeasureItemId: null,
        }))
        let stored = initial
        const saves: unknown[] = []
        const spy = vi.spyOn(diezApi, 'request')
        const fallback = spy.getMockImplementation()!
        spy.mockImplementation(async (request, parse, options) => {
            if (request.method === apiMethods.getCapabilities)
                return parse({
                    methods: {
                        [method]: true,
                        [apiMethods.checkStd3300CalculationFunctionCoverage]: true,
                        [apiMethods.checkFalconCalculationFunctionCoverage]: true,
                    },
                })
            if (request.method === apiMethods.getDiagnosticRoutes)
                return parse(
                    stored.length
                        ? [
                              {
                                  ...identity,
                                  id: 22,
                                  name: 'Стандарт',
                                  routeContractVersion: 5,
                                  [standardFlag]: true,
                                  items: stored,
                              },
                          ]
                        : [],
                )
            if (request.method === method) {
                const data = request.data as {changes: {itemId: number}[]}
                saves.push(data)
                stored = stored.filter(({id}) => !data.changes.some(({itemId}) => itemId === id))
                throw Error('TIMEOUT')
            }
            return fallback(request, parse, options)
        })

        const user = userEvent.setup()
        const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=703')
        const remove = async (label: string, branch: string) => {
            fireEvent.contextMenu(await screen.findByRole('button', {name: label}))
            await user.click(
                await screen.findByRole('menuitem', {name: `Удалить маршрут ${branch}`}),
            )
        }
        await remove('Вертикальное', 'направления')
        expect(screen.queryByRole('button', {name: 'Вертикальное'})).not.toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Опора 1'})).toBeVisible()
        expect(saves).toHaveLength(0)
        await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
        expect(await screen.findByRole('button', {name: 'Вертикальное'})).toBeVisible()

        await remove('Вертикальное', 'направления')
        await remove('Опора 2', 'опоры')
        expect(screen.queryByRole('button', {name: 'Опора 2'})).not.toBeInTheDocument()
        expect(router.state.location.search).toContain('function=703')
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(saves).toHaveLength(0)
        const submit = async () => {
            await user.click(screen.getByRole('button', {name: 'Сохранить'}))
            const dialog = await screen.findByRole('dialog', {
                name: 'Сохранить изменения в базе?',
            })
            await user.click(within(dialog).getByRole('button', {name: 'Да'}))
        }
        await submit()
        await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled())
        await submit()
        expect(await screen.findByText('Изменения расчётного маршрута сохранены.')).toBeVisible()
        const kept = [703, 706]
        await waitFor(() =>
            expect(screen.getByRole('button', {name: 'Отменить изменения'})).toBeDisabled(),
        )
        expect(saves).toEqual([
            {
                ...identity,
                changes: initial
                    .filter(({id}) => !kept.includes(id))
                    .map(({id, diagnosisConfig}) => ({
                        itemId: id,
                        expectedDiagnosisConfig: diagnosisConfig,
                        ...((family === 'СТД-500' || family === 'СТД-510') && {
                            diagnosisConfig: null,
                        }),
                    })),
            },
        ])
        expect(stored.map(({id}) => id)).toEqual(kept)

        await remove('Опора 1', 'опоры')
        expect(stored.map(({id}) => id)).toEqual(kept)
        await submit()
        expect(stored).toEqual([])
        await act(() =>
            queryClient.refetchQueries({queryKey: queryKeys.routesEditor.list(12, true)}),
        )
        await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled())
        await submit()
        await waitFor(() =>
            expect(screen.queryByRole('button', {name: 'Опора 1'})).not.toBeInTheDocument(),
        )
        expect(saves).toHaveLength(2)
    },
)

test('сохраняет пустой состав существующего расчётного маршрута V5 после удаления опоры', async () => {
    const signal = {
        deviceType: 'STD510',
        inputKind: 'Signal',
        mode: 'Ordinary',
        units: 'Accel',
        input: 'PlugAndPlay',
        size: 8192,
        upperFreq: 1000,
        filterFreq: 0,
        avgCount: 1,
        fulcrumNo: 1,
        direction: 'Vert',
    }
    const source = std510Source()
    source.items[0]!.measurementConfig.standard = {...signal, unitChannelNo: null}
    persisted = [source]
    const initial = [{id: source.items[0]!.id, diagnosisConfig: {standard: signal}}]
    let items = initial
    let readbackLost = false
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation(async (command, parse, options) => {
        if (command.method === apiMethods.getCapabilities)
            return parse({
                diagnosticRouteEditor: {
                    routeContractVersion: 5,
                    updateSupported: true,
                    measureRouteWritePerformed: false,
                    deviceIoSupported: false,
                },
                methods: {[apiMethods.createStd510StandardCalculationRoute]: true},
            })
        if (command.method === apiMethods.getDiagnosticRoutes) {
            if (writes.length && (command.data as {ids?: number[]}).ids && !readbackLost) {
                readbackLost = true
                throw Error('TIMEOUT')
            }
            return parse([
                {
                    id: 19,
                    uid: 12,
                    name: 'Расчёт оборудования',
                    measureRouteId: 8,
                    routeContractVersion: 5,
                    measureRoute: {id: 8, routeTypeId: 17},
                    items,
                },
            ])
        }
        if (command.method === apiMethods.putDiagnosticRouteBundle) {
            const data = command.data as {diagnosticRoute: {items: typeof items}}
            writes.push(data)
            items = data.diagnosticRoute.items
            return parse({
                success: true,
                uid: 12,
                diagnosticRouteId: 19,
                measureRouteId: 8,
                routeContractVersion: 5,
                diagnosticRoutesSaved: 1,
                diagnosticRouteItemsSaved: 0,
                diagnosisConfigItemsSaved: 0,
                measureRoutesSaved: 0,
                measureRouteItemsSaved: 0,
                measureRouteItemsDeleted: 0,
            })
        }
        return fallback(command, parse, options)
    })
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=19')
    await screen.findByRole('toolbar', {name: 'Действия расчётного маршрута'})
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить маршрут опоры'}))
    expect(screen.queryByRole('button', {name: 'Опора 1'})).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
    const save = screen.getByRole('button', {name: 'Сохранить'})
    const confirmSave = async () => {
        await user.click(save)
        const confirmation = await screen.findByRole('dialog', {
            name: 'Сохранить изменения в базе?',
        })
        await user.click(within(confirmation).getByRole('button', {name: 'Да'}))
    }
    await confirmSave()
    expect(
        await screen.findByText('Пока не удалось подтвердить сохранение расчётного маршрута.'),
    ).toBeVisible()
    expect(screen.getByRole('button', {name: 'Удалить функцию'})).toBeDisabled()
    expect(save).toBeEnabled()
    await confirmSave()
    expect(await screen.findByText('Расчётный маршрут сохранён')).toBeVisible()
    expect(writes).toEqual([
        expect.objectContaining({
            diagnosticRoute: expect.objectContaining({id: 19, measureRouteId: 8, items: []}),
            expectedDiagnosticItems: [expect.objectContaining({id: initial[0]!.id})],
        }),
    ])
    expect(router.state.location.search).toContain('route=19')
    expect(await screen.findByRole('button', {name: 'Стандартный маршрут'})).toBeEnabled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Измерительный'}))
    await user.click(await screen.findByRole('tab', {name: 'Расчётный'}))
    expect(
        await screen.findByRole('dialog', {name: 'Маршрут расчёта отсутствует. Создать?'}),
    ).toBeVisible()
    expect(persisted[0]!.items[0]!.measurementConfig.standard).toEqual({
        ...signal,
        unitChannelNo: null,
    })
})

test.each(['СТД-500', 'СТД-510'])(
    '%s проверяет сигнал при смене функции и сохраняет принятые правки одним запросом',
    async (family) => {
        const std500 = family === 'СТД-500'
        const previewMethod = std500
            ? apiMethods.editStd500CalculationFunction
            : apiMethods.editStd510CalculationFunction
        const saveMethod = std500
            ? apiMethods.saveStd500CalculationChanges
            : apiMethods.saveStd510CalculationChanges
        persisted = [std500 ? std500Source() : std510Source()]
        const initial = {
            deviceType: 'AudioCard',
            inputKind: 'Spectrum',
            mode: 'Ordinary',
            input: 'Lin',
            units: 'Accel',
            frequencyBand: 'Low',
            upperFreq: 1000,
            filterFreq: 0,
            size: 1600,
            avgCount: 4,
            fulcrumNo: 1,
            direction: 'Vert',
        }
        const identity = {uid: 12, measureRouteId: 8, diagnosticRouteId: 22}
        const stored = [701, 702].map((id) => ({
            id,
            diagnosisConfig: {standard: {...initial}},
            sourceMeasureItemId: null,
        }))
        const request = vi.spyOn(diezApi, 'request')
        const fallback = request.getMockImplementation()!
        const previews: unknown[] = []
        const saves: unknown[] = []
        request.mockImplementation(async (command, parse, options) => {
            if (std500 && command.method === apiMethods.getCapabilities)
                return parse({methods: {[previewMethod]: true, [saveMethod]: true}})
            if (command.method === apiMethods.getDiagnosticRoutes)
                return parse([
                    {
                        ...identity,
                        id: 22,
                        name: 'Стандарт',
                        ...(std500
                            ? {std500CalculationStandard: true}
                            : {std510CalculationStandard: true}),
                        routeContractVersion: 5,
                        items: stored,
                    },
                ])
            if (command.method === previewMethod) {
                const data = command.data as {previewCoverage?: boolean; itemId: number}
                previews.push(data)
                return parse({
                    ...identity,
                    itemId: data.itemId,
                    status: 'uncovered',
                    routeDeleted: false,
                    requiredFrequency: 1000,
                    requiredDuration: 4,
                    canAddSignal: true,
                })
            }
            if (command.method === saveMethod) {
                const {changes} = command.data as {
                    changes: {
                        itemId: number
                        diagnosisConfig: (typeof stored)[number]['diagnosisConfig']
                    }[]
                }
                saves.push(changes)
                return parse({
                    ...identity,
                    status: 'saved',
                    routeDeleted: false,
                    changes: changes.map((change) => {
                        const item = stored.find(({id}) => id === change.itemId)!
                        item.diagnosisConfig = change.diagnosisConfig
                        return {
                            itemId: item.id,
                            status: 'saved',
                            diagnosisConfig: item.diagnosisConfig,
                            sourceMeasureItemId: null,
                        }
                    }),
                })
            }
            return fallback(command, parse, options)
        })
        const user = userEvent.setup()
        const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
        const size = () => screen.getByRole('spinbutton', {name: /Длина реализации/})
        await screen.findByRole('spinbutton', {name: /Длина реализации/})
        fireEvent.change(size(), {target: {value: '3200'}})
        await user.click(await screen.findByRole('button', {name: /№702/}))
        const coverage = await screen.findByRole('dialog', {
            name: 'Нет подходящего измерительного сигнала',
        })
        expect(router.state.location.search).toContain('function=701')
        await user.click(within(coverage).getByRole('button', {name: 'Отмена'}))
        expect(router.state.location.search).toContain('function=701')
        expect(size()).toHaveValue(3200)
        await user.click(await screen.findByRole('button', {name: /№702/}))
        const retried = await screen.findByRole('dialog', {
            name: 'Нет подходящего измерительного сигнала',
        })
        await user.click(within(retried).getByRole('button', {name: 'Продолжить без привязки'}))
        await waitFor(() => expect(router.state.location.search).toContain('function=702'))
        expect(stored[0]!.diagnosisConfig.standard.size).toBe(1600)
        expect(previews).toEqual([
            expect.objectContaining({previewCoverage: true, itemId: 701}),
            expect.objectContaining({previewCoverage: true, itemId: 701}),
        ])
        expect(saves).toHaveLength(0)
        fireEvent.change(size(), {target: {value: '800'}})
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        const confirmation = await screen.findByRole('dialog', {
            name: 'Сохранить изменения в базе?',
        })
        await user.click(within(confirmation).getByRole('button', {name: 'Нет'}))
        expect(saves).toHaveLength(0)
        expect(size()).toHaveValue(800)
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await user.click(
            within(
                await screen.findByRole('dialog', {name: 'Сохранить изменения в базе?'}),
            ).getByRole('button', {name: 'Да'}),
        )
        await waitFor(() =>
            expect(stored.map(({diagnosisConfig}) => diagnosisConfig.standard.size)).toEqual([
                3200, 800,
            ]),
        )

        expect(saves).toEqual([
            [
                expect.objectContaining({itemId: 701, allowUncovered: true}),
                expect.objectContaining({itemId: 702}),
            ],
        ])
    },
)

test.each([
    {family: 'STD3300', lostLastReceipt: false},
    {family: 'STD3300', lostLastReceipt: true},
    {family: 'Falcon', lostLastReceipt: false},
    {family: 'Falcon', lostLastReceipt: true},
])(
    '$family создаёт и удаляет стандарт (ответ последнего удаления потерян: $lostLastReceipt)',
    async ({family, lostLastReceipt}) => {
        const falcon = family === 'Falcon'
        const targetDeviceTypeCode = falcon ? 16 : 18
        const signal = falcon ? {upperFreq: 80000, size: 2048} : {upperFreq: 8000, size: 32768}
        const source = structuredClone(wireRoute)
        source.items[0]!.measurementConfig.standard.deviceType = family
        persisted = [
            {...source, targetDeviceTypeCode: lostLastReceipt ? null : targetDeviceTypeCode},
        ]
        const identity = {uid: 12, measureRouteId: 8, diagnosticRouteId: 22}
        const initial = {
            standard: {
                deviceType: 'AudioCard',
                inputKind: 'Signal',
                mode: 'Ordinary',
                units: 'mm',
                upperFreq: 5000,
                filterFreq: 0,
                size: 8192,
                avgCount: 1,
                fulcrumNo: 1,
                direction: 'Vert',
            },
        }
        const items = [701, 702, 703].map((id) => ({
            id,
            diagnosisConfig:
                falcon && id === 702
                    ? {standard: {...initial.standard, units: 'mkm'}}
                    : structuredClone(initial),
            sourceMeasureItemId: null as number | null,
        }))
        const preview = falcon
            ? apiMethods.checkFalconCalculationFunctionCoverage
            : apiMethods.checkStd3300CalculationFunctionCoverage
        const save = falcon
            ? apiMethods.saveFalconCalculationFunctionChanges
            : apiMethods.saveStd3300CalculationFunctionChanges
        const create = falcon
            ? apiMethods.createFalconStandardCalculationRoute
            : apiMethods.createStd3300StandardCalculationRoute
        const writes: unknown[] = []
        const previews: unknown[] = []
        let created = false
        const request = vi.spyOn(diezApi, 'request')
        const fallback = request.getMockImplementation()!
        request.mockImplementation(async (command, parse, options) => {
            if (command.method === apiMethods.getCapabilities)
                return parse({methods: {[create]: true, [preview]: true, [save]: true}})
            if (command.method === create) {
                if (created) {
                    identity.diagnosticRouteId = 23
                    items.push({
                        id: 801,
                        diagnosisConfig: structuredClone(initial),
                        sourceMeasureItemId: null,
                    })
                }
                created = true
                return parse({...identity, created: true})
            }
            if (command.method === apiMethods.getDiagnosticRoutes)
                return parse(
                    created && items.length
                        ? [
                              {
                                  id: identity.diagnosticRouteId,
                                  name: 'Стандарт',
                                  ...identity,
                                  routeContractVersion: 5,
                                  [falcon
                                      ? 'falconCalculationStandard'
                                      : 'std3300CalculationStandard']: true,
                                  items,
                              },
                          ]
                        : [],
                )
            if (command.method === preview) {
                const {itemId} = command.data as {itemId: number}
                previews.push(command.data)
                return parse({
                    ...identity,
                    itemId,
                    status: 'uncovered',
                    routeDeleted: false,
                    requiredFrequency: falcon ? 50000 : 5000,
                    requiredDuration: falcon ? 0.02 : 4,
                    canAddSignal: true,
                    coveringSignalUpperFreq: signal.upperFreq,
                    coveringSignalSize: signal.size,
                })
            }
            if (command.method === save) {
                const {changes} = command.data as {
                    changes: {
                        itemId: number
                        diagnosisConfig?: typeof initial
                        addCoveringSignal?: true
                    }[]
                }
                writes.push(changes)
                const results = changes.map(({itemId, diagnosisConfig, addCoveringSignal}) => {
                    const index = items.findIndex(({id}) => id === itemId)
                    if (!diagnosisConfig) {
                        items.splice(index, 1)
                        return {itemId, status: 'deleted'}
                    }
                    const item = items[index]!
                    item.diagnosisConfig = diagnosisConfig
                    if (addCoveringSignal) {
                        persisted[0]!.items.push({
                            ...wireRoute.items[0]!,
                            id: 991,
                            measurementConfig: {
                                standard: {
                                    ...wireRoute.items[0]!.measurementConfig.standard,
                                    deviceType: family,
                                    ...signal,
                                },
                            },
                        })
                    }
                    if (persisted[0]!.items.some(({id}) => id === 991))
                        item.sourceMeasureItemId = 991
                    return {
                        itemId,
                        status: 'saved',
                        diagnosisConfig,
                        sourceMeasureItemId: item.sourceMeasureItemId,
                    }
                })
                if (!items.length && lostLastReceipt) throw Error('TIMEOUT')
                return parse({
                    ...identity,
                    status: 'saved',
                    routeDeleted: !items.length,
                    changes: results,
                })
            }
            return fallback(command, parse, options)
        })
        localStorage.setItem('diez:measure-route:1:12', '8')
        const router = open('/routes?node=unit%3A12&purpose=diagnostic')
        const user = userEvent.setup()
        const creationPrompt = await screen.findByRole('dialog', {
            name: 'Маршрут расчёта отсутствует. Создать?',
        })
        await user.click(within(creationPrompt).getByRole('button', {name: 'Да'}))
        await waitFor(() => expect(router.state.location.search).toContain('route=22'))
        await user.click(await screen.findByRole('button', {name: 'Раскрыть Вертикальное'}))
        await user.click(screen.getByRole('button', {name: /№701/}))
        const upper = await screen.findByRole('spinbutton', {name: 'Верхняя частота:'})
        expect(upper).toHaveValue(5000)
        expect(
            screen.getByRole('combobox', {name: 'Варианты: Верхняя частота:'}),
        ).toHaveTextContent(falcon ? '5000 Гц' : '8000 Гц')
        expect(screen.getByRole('combobox', {name: 'Единицы измер.:'})).toHaveTextContent(
            falcon ? 'Перемещение(мил)' : 'Перемещение(мм)',
        )
        await user.click(screen.getByRole('combobox', {name: 'Единицы измер.:'}))
        await user.click(await screen.findByRole('option', {name: 'Ускорение(м/c2)'}))
        fireEvent.change(screen.getByRole('textbox', {name: 'Комментарий:'}), {
            target: {value: 'проверка'},
        })
        await user.click(screen.getByRole('button', {name: /№702/}))
        const question = {
            name: new RegExp(
                `В маршруте измерений не задан сигнал.*${signal.upperFreq} Гц, ${signal.size} линий`,
            ),
        }
        await user.click(
            within(await screen.findByRole('dialog', question)).getByRole('button', {
                name: 'Отмена',
            }),
        )
        expect(router.state.location.search).toContain('function=701')
        expect(screen.getByRole('textbox', {name: 'Комментарий:'})).toHaveValue('проверка')
        await user.click(screen.getByRole('button', {name: /№702/}))
        await user.click(
            within(await screen.findByRole('dialog', question)).getByRole('button', {name: 'Да'}),
        )
        await waitFor(() => expect(router.state.location.search).toContain('function=702'))
        expect(previews).toHaveLength(2)
        expect(previews[0]).toMatchObject({
            ...identity,
            itemId: 701,
            expectedDiagnosisConfig: initial,
        })
        expect(previews[0]).not.toHaveProperty('previewCoverage')
        expect(writes).toEqual([])
        const secondUnits = screen.getByRole('combobox', {name: 'Единицы измер.:'})
        expect(secondUnits).toHaveTextContent(falcon ? 'Перемещение(мкм)' : 'Перемещение(мм)')
        if (falcon) {
            await user.click(secondUnits)
            await user.click(await screen.findByRole('option', {name: 'Перемещение(мил)'}))
        }
        fireEvent.change(screen.getByRole('textbox', {name: 'Комментарий:'}), {
            target: {value: 'общий сигнал'},
        })
        await user.click(screen.getByRole('button', {name: /№703/}))
        await waitFor(() => expect(router.state.location.search).toContain('function=703'))
        expect(previews).toHaveLength(3)
        expect(writes).toEqual([])
        expect(await screen.findByRole('button', {name: /№703/, current: true})).toBeVisible()
        await user.click(screen.getByRole('button', {name: 'Удалить функцию'}))
        expect(await screen.findByText('Функция будет удалена при сохранении.')).toBeVisible()
        const confirmSave = async () => {
            await user.click(screen.getByRole('button', {name: 'Сохранить'}))
            const confirmation = await screen.findByRole('dialog', {
                name: 'Сохранить изменения в базе?',
            })
            await user.click(within(confirmation).getByRole('button', {name: 'Да'}))
        }
        await confirmSave()
        await waitFor(() =>
            expect({
                writes: writes.length,
                function: new URLSearchParams(router.state.location.search).get('function'),
                alert: screen.queryByText(
                    /Не удалось подтвердить сохранение|Повторное чтение|Неожиданный ответ/,
                )?.textContent,
            }).toEqual({writes: 1, function: '702', alert: undefined}),
        )
        expect(writes).toEqual([
            [
                expect.objectContaining({
                    itemId: 701,
                    addCoveringSignal: true,
                    diagnosisConfig: {
                        standard: {...initial.standard, units: 'Accel', comment: ';проверка|'},
                    },
                }),
                expect.objectContaining({
                    itemId: 702,
                    diagnosisConfig: {standard: {...initial.standard, comment: ';общий сигнал|'}},
                }),
                {itemId: 703, expectedDiagnosisConfig: initial},
            ],
        ])
        expect(items.map(({sourceMeasureItemId}) => sourceMeasureItemId)).toEqual([991, 991])
        await user.click(screen.getByRole('button', {name: /№701/}))
        await user.click(screen.getByRole('button', {name: 'Удалить функцию'}))
        await user.click(screen.getByRole('button', {name: /№702/}))
        await user.click(screen.getByRole('button', {name: 'Удалить функцию'}))
        await confirmSave()
        if (lostLastReceipt) {
            await screen.findByText(
                'Не удалось подтвердить сохранение. Отмените правку, чтобы перечитать маршрут.',
            )
            await confirmSave()
        }
        expect(writes).toHaveLength(2)
        await waitFor(() => expect(router.state.location.search).not.toContain('route=22'))
        expect(persisted[0]!.items.map(({id}) => id)).toEqual([81, 991])
        const standardButton = () => screen.getByRole('button', {name: 'Стандартный маршрут'})
        await waitFor(() => expect(standardButton()).toBeEnabled())
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await user.click(standardButton())
        const manualPrompt = await screen.findByRole('dialog', {
            name: 'Маршрут расчёта отсутствует. Создать?',
        })
        await user.click(within(manualPrompt).getByRole('button', {name: 'Нет'}))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await user.click(screen.getByRole('tab', {name: 'Измерительный'}))
        await user.click(await screen.findByRole('tab', {name: 'Расчётный'}))
        const recreate = await screen.findByRole('dialog', {
            name: 'Маршрут расчёта отсутствует. Создать?',
        })
        expect(request.mock.calls.filter(([command]) => command.method === create)).toHaveLength(1)
        await user.click(within(recreate).getByRole('button', {name: 'Да'}))
        await waitFor(() => expect(router.state.location.search).toContain('route=23'))
        expect(request.mock.calls.filter(([command]) => command.method === create)).toHaveLength(2)
        expect(request.mock.calls.map(([command]) => command)).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    method: apiMethods.getDiagnosticRoutes,
                    data: {uid: 12, routeContractVersion: 5, ids: [22]},
                }),
            ]),
        )
    },
    15_000,
)

test.each([
    {
        family: 'STD3300',
        code: 18,
        lastType: 18,
        method: apiMethods.createStd3300StandardCalculationRoute,
    },
    {
        family: 'Falcon',
        code: 16,
        lastType: 19,
        method: apiMethods.createFalconStandardCalculationRoute,
    },
] as const)(
    '$family предлагает расчёт для «Основного» после перехода из измерительного маршрута другого вида',
    async ({code, lastType, method}) => {
        const main = {
            ...structuredClone(wireRoute),
            name: 'Основной источник',
            targetDeviceTypeCode: code,
        }
        persisted = [main, {...main, id: 9, routeTypeId: lastType, name: 'Другой вид'}]
        const request = vi.spyOn(diezApi, 'request')
        const fallback = request.getMockImplementation()!
        request.mockImplementation((command, parse, options) => {
            if (command.method === apiMethods.getDiagnosticRoutes) return Promise.resolve(parse([]))
            if (command.method === apiMethods.getCapabilities)
                return Promise.resolve(parse({methods: {[method]: true}}))
            return fallback(command, parse, options)
        })
        const user = userEvent.setup()
        const router = open('/routes?node=unit%3A12&route=9')
        await waitFor(() => expect(localStorage.getItem('diez:measure-route:1:12')).toBe('9'))
        await user.click(await screen.findByRole('tab', {name: 'Расчётный'}))
        const offer = await screen.findByRole('dialog', {name: /Маршрут расч[её]та отсутствует/})
        expect(offer).toHaveTextContent('Измерительный маршрут: Основной источник')
        expect(request.mock.calls.some(([command]) => command.method === method)).toBe(false)
        await user.click(within(offer).getByRole('button', {name: 'Нет'}))
        await user.click(screen.getByRole('tab', {name: 'Измерительный'}))
        await waitFor(() => expect(router.state.location.search).toContain('route=9'))
    },
)

test('после СКЗ Фалькона открывает сохранённый расчёт единственного основного СТД-500', async () => {
    persisted = [
        std500Source(),
        {...structuredClone(wireRoute), id: 9, routeTypeId: 19, targetDeviceTypeCode: 16},
        {...structuredClone(wireRoute), id: 10, routeTypeId: 18, targetDeviceTypeCode: 18},
    ]
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation((command, parse, options) => {
        if (command.method !== apiMethods.getDiagnosticRoutes)
            return fallback(command, parse, options)
        return Promise.resolve(
            parse([
                {
                    id: 22,
                    uid: 12,
                    measureRouteId: 8,
                    name: 'Расчёт для основного',
                    routeContractVersion: 5,
                    std500CalculationStandard: true,
                    items: [
                        {
                            id: 701,
                            diagnosisConfig: {
                                standard: {
                                    deviceType: 'AudioCard',
                                    inputKind: 'Spectrum',
                                    mode: 'Ordinary',
                                    units: 'Accel',
                                    upperFreq: 1000,
                                    size: 1600,
                                    avgCount: 4,
                                    fulcrumNo: 1,
                                    direction: 'Vert',
                                },
                            },
                        },
                    ],
                },
            ]),
        )
    })
    localStorage.setItem(
        'diez.workspace.1.analyzer',
        JSON.stringify({
            id: 'type:16',
            name: 'Falcon',
            model: 'Falcon',
            family: 'FALCON',
            deviceTypeCode: 16,
        }),
    )
    localStorage.setItem('diez:measure-route:1:12', '9')
    const router = open('/routes?node=unit%3A12&purpose=diagnostic')
    await waitFor(() => expect(router.state.location.search).toContain('route=22'))
    expect(screen.getByRole('heading', {name: 'Расчётный маршрут'})).toBeVisible()
    expect(screen.queryByRole('combobox', {name: 'Маршрут агрегата'})).not.toBeInTheDocument()
    expect(screen.getByText('Прибор маршрута — СТД-500')).toBeVisible()
    expect(screen.queryByText('Выбранный прибор — Falcon')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test.each([
    {family: 'STD3300', targetDeviceTypeCode: 18, kind: 'Специальный', typeId: 18},
    {family: 'STD3300', targetDeviceTypeCode: 18, kind: 'СКЗ', typeId: 19},
    {family: 'Falcon', targetDeviceTypeCode: 16, kind: 'Специальный', typeId: 18},
    {family: 'Falcon', targetDeviceTypeCode: 16, kind: 'СКЗ', typeId: 19},
])('$family не предлагает создать стандарт вида $kind', async ({typeId, targetDeviceTypeCode}) => {
    persisted = [{...structuredClone(wireRoute), routeTypeId: typeId, targetDeviceTypeCode}]
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation((command, parse, options) => {
        if (command.method === apiMethods.getDiagnosticRoutes) return Promise.resolve(parse([]))
        return fallback(command, parse, options)
    })
    localStorage.setItem('diez:measure-route:1:12', '8')
    open('/routes?node=unit%3A12&purpose=diagnostic')
    await waitFor(() => {
        expect(queryClient.getQueryState(queryKeys.routesEditor.list(12, false))?.status).toBe(
            'success',
        )
        expect(queryClient.getQueryState(queryKeys.routesEditor.types)?.status).toBe('success')
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Для расчёта нужен основной измерительный маршрут.')).toBeVisible()
    expect(
        request.mock.calls.some(([command]) => command.method === apiMethods.getCapabilities),
    ).toBe(false)
})

test('при двух «Основных» разных приборов без явного выбора расчёт автоматически не открывается', async () => {
    persisted = [std500Source(), {...std510Source(), id: 9}]
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation((command, parse, options) => {
        if (command.method !== apiMethods.getDiagnosticRoutes)
            return fallback(command, parse, options)
        return Promise.resolve(
            parse(
                [8, 9].map((measureRouteId) => ({
                    id: measureRouteId + 20,
                    uid: 12,
                    measureRouteId,
                    name: 'Сохранённый расчёт',
                    routeContractVersion: 5,
                    items: [],
                })),
            ),
        )
    })
    const router = open('/routes?node=unit%3A12&purpose=diagnostic')
    expect(
        await screen.findByText('Выберите нужный маршрут «Основной» во вкладке «Измерения».'),
    ).toBeVisible()
    expect(new URLSearchParams(router.state.location.search).has('route')).toBe(false)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('сбой чтения измерительных маршрутов при переходе в расчёты можно повторить', async () => {
    persisted = [std500Source()]
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    let read = 0
    request.mockImplementation((command, parse, options) => {
        if (command.method === apiMethods.getDiagnosticRoutes) return Promise.resolve(parse([]))
        if (command.method === apiMethods.getCapabilities)
            return Promise.resolve(
                parse({methods: {[apiMethods.createStd500StandardCalculationRoute]: true}}),
            )
        if (command.method === apiMethods.getMeasureRoutes && ++read === 1)
            return Promise.reject(Error('Нет связи'))
        return fallback(command, parse, options)
    })
    open('/routes?node=unit%3A12&purpose=diagnostic')
    expect(
        await screen.findByText('Не удалось проверить основной измерительный маршрут'),
    ).toBeVisible()
    await userEvent.click(screen.getByRole('button', {name: 'Повторить загрузку'}))
    expect(await screen.findByRole('dialog', {name: /Маршрут расчёта отсутствует/})).toBeVisible()
    expect(read).toBe(2)
})

test('на старом сервере состав стандарта СТД-3300 доступен для чтения', async () => {
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    const body = {
        deviceType: 'AudioCard',
        inputKind: 'Signal',
        mode: 'Ordinary',
        upperFreq: 8000,
        size: 32768,
        units: 'Accel',
        fulcrumNo: 1,
        direction: 'Vert',
    }
    request.mockImplementation((command, parse, options) => {
        if (command.method === apiMethods.getCapabilities)
            return Promise.resolve(parse({methods: {getDiagnosticRoutes: true}}))
        if (command.method === apiMethods.getDiagnosticRoutes)
            return Promise.resolve(
                parse([
                    {
                        id: 22,
                        uid: 12,
                        measureRouteId: 8,
                        name: 'Стандарт',
                        routeContractVersion: 5,
                        std3300CalculationStandard: true,
                        items: [701, 702].map((id) => ({id, diagnosisConfig: {standard: body}})),
                    },
                ]),
            )
        return fallback(command, parse, options)
    })
    const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
    const user = userEvent.setup()
    expect(
        await screen.findByText(
            'Редактирование расчётного маршрута СТД-3300 недоступно на сервере',
        ),
    ).toBeVisible()
    const size = screen.getByRole('spinbutton', {name: 'Длина реализации:'})
    expect(size).toHaveValue(32768)
    expect(size).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Удалить функцию'})).toBeDisabled()
    await user.click(await screen.findByRole('button', {name: /№702/}))
    await waitFor(() => expect(router.state.location.search).toContain('function=702'))
    expect(
        request.mock.calls.some(
            ([command]) => command.method === apiMethods.saveStd3300CalculationFunctionChanges,
        ),
    ).toBe(false)
})

test.each(['STD3300', 'Falcon'])('%s сохраняет пакет без привязки', async (family) => {
    const falcon = family === 'Falcon'
    const uncoveredFrequency = falcon ? 80001 : 40000
    const preview = falcon
        ? apiMethods.checkFalconCalculationFunctionCoverage
        : apiMethods.checkStd3300CalculationFunctionCoverage
    const save = falcon
        ? apiMethods.saveFalconCalculationFunctionChanges
        : apiMethods.saveStd3300CalculationFunctionChanges
    const target = {uid: 12, measureRouteId: 8, diagnosticRouteId: 22}
    const initial = {
        standard: {
            deviceType: 'AudioCard',
            inputKind: 'Spectrum',
            mode: 'Ordinary',
            upperFreq: 5000,
            filterFreq: 0,
            size: 1600,
            avgCount: 1,
            units: 'Accel',
            fulcrumNo: 1,
            direction: 'Vert',
        },
    }
    type Change = {itemId: number; diagnosisConfig: typeof initial; allowUncovered?: true}
    const stored = [701, 702].map((id) => ({
        id,
        diagnosisConfig: initial,
        sourceMeasureItemId: id === 701 ? 81 : null,
    }))
    const batches: Change[][] = []
    const previews: unknown[] = []
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation((command, parse, options) => {
        if (command.method === apiMethods.getCapabilities)
            return Promise.resolve(
                parse({
                    methods: {
                        [preview]: true,
                        [save]: true,
                    },
                }),
            )
        if (command.method === apiMethods.getDiagnosticRoutes)
            return Promise.resolve(
                parse([
                    {
                        id: 22,
                        ...target,
                        name: 'Стандарт',
                        routeContractVersion: 5,
                        [falcon ? 'falconCalculationStandard' : 'std3300CalculationStandard']: true,
                        items: stored,
                    },
                ]),
            )
        if (command.method === preview) {
            previews.push(command.data)
            return Promise.resolve(parse({...target, itemId: 701, status: 'ready'}))
        }
        if (command.method === save) {
            const {changes} = command.data as {changes: Change[]}
            batches.push(changes)
            if (changes.some(({itemId, allowUncovered}) => itemId === 702 && !allowUncovered))
                return Promise.resolve(
                    parse({
                        ...target,
                        itemId: 702,
                        status: 'uncovered',
                        routeDeleted: false,
                        requiredFrequency: uncoveredFrequency,
                        requiredDuration: 1,
                        canAddSignal: false,
                    }),
                )
            const results = changes.map(({itemId, diagnosisConfig}) => {
                const item = stored.find(({id}) => id === itemId)!
                item.diagnosisConfig = diagnosisConfig
                return {
                    itemId,
                    diagnosisConfig,
                    status: 'saved',
                    sourceMeasureItemId: item.sourceMeasureItemId,
                }
            })
            return Promise.resolve(
                parse({...target, status: 'saved', changes: results, routeDeleted: false}),
            )
        }
        return fallback(command, parse, options)
    })
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
    const user = userEvent.setup()
    const field = () => screen.getByRole('spinbutton', {name: 'Верхняя частота:'})
    await waitFor(() => expect(field()).toBeEnabled())
    const filter = () => screen.getByRole('spinbutton', {name: 'Частота фильтра:'})
    async function choose(label: string, value: string) {
        await user.click(screen.getByRole('combobox', {name: label}))
        await user.click(await screen.findByRole('option', {name: value}))
    }
    await choose('Режим измерения', 'Огибающая')
    expect(field()).toHaveValue(5000)
    expect(filter()).toHaveValue(0)
    expect(screen.getByRole('combobox', {name: 'Варианты: Верхняя частота:'})).toHaveTextContent(
        '500 Гц',
    )
    expect(screen.getByRole('combobox', {name: 'Варианты: Частота фильтра:'})).toHaveTextContent(
        '8000 Гц',
    )
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await user.click(await screen.findByRole('button', {name: /№702/}))
    expect(previews).toEqual([])
    expect(batches).toEqual([])
    expect(filter()).toHaveValue(0)
    await choose('Варианты: Частота фильтра:', '10000 Гц')
    expect(filter()).toHaveValue(10000)
    await user.click(await screen.findByRole('button', {name: /№702/}))
    await waitFor(() => expect(filter()).toBeDisabled())
    expect(field()).toHaveValue(5000)
    expect(screen.getByRole('combobox', {name: 'Варианты: Верхняя частота:'})).toHaveTextContent(
        falcon ? '5000 Гц' : '8000 Гц',
    )
    expect(previews).toEqual([
        expect.objectContaining({
            itemId: 701,
            diagnosisConfig: {
                standard: expect.objectContaining({
                    mode: 'Rounded',
                    upperFreq: 5000,
                    filterFreq: 10000,
                }),
            },
        }),
    ])
    fireEvent.change(field(), {target: {value: String(uncoveredFrequency)}})
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    const confirm = await screen.findByRole('dialog', {name: 'Сохранить изменения в базе?'})
    await user.click(within(confirm).getByRole('button', {name: 'Да'}))
    const uncovered = await screen.findByRole('dialog', {name: 'Продолжить добавление?'})
    expect(stored.map(({diagnosisConfig}) => diagnosisConfig.standard.upperFreq)).toEqual([
        5000, 5000,
    ])
    expect(batches).toHaveLength(1)
    await user.click(within(uncovered).getByRole('button', {name: 'ОК'}))
    await waitFor(() =>
        expect(stored.map(({diagnosisConfig}) => diagnosisConfig.standard.upperFreq)).toEqual([
            5000,
            uncoveredFrequency,
        ]),
    )
    expect(batches).toHaveLength(2)
    expect(stored.map(({sourceMeasureItemId}) => sourceMeasureItemId)).toEqual([81, null])
    expect(batches[1]).toEqual([
        expect.objectContaining({
            itemId: 701,
            diagnosisConfig: {
                standard: expect.objectContaining({
                    mode: 'Rounded',
                    upperFreq: 5000,
                    filterFreq: 10000,
                }),
            },
        }),
        expect.objectContaining({itemId: 702, allowUncovered: true}),
    ])
    expect(stored.map(({sourceMeasureItemId}) => sourceMeasureItemId)).toEqual([81, null])
})

test('Falcon снимает защиту перехода после восстановления последнего черновика', async () => {
    const target = {uid: 12, measureRouteId: 8, diagnosticRouteId: 22}
    const preview = apiMethods.checkFalconCalculationFunctionCoverage
    const save = apiMethods.saveFalconCalculationFunctionChanges
    const initial = {
        standard: {
            deviceType: 'AudioCard',
            inputKind: 'Spectrum',
            mode: 'Ordinary',
            upperFreq: 5000,
            frequencyBand: 'High',
            filterFreq: 0,
            size: 1600,
            avgCount: 1,
            units: 'Accel',
            fulcrumNo: 1,
            direction: 'Vert',
        },
    }
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation((command, parse, options) => {
        if (command.method === apiMethods.getCapabilities)
            return Promise.resolve(parse({methods: {[preview]: true, [save]: true}}))
        if (command.method === apiMethods.getDiagnosticRoutes)
            return Promise.resolve(
                parse([
                    {
                        id: 22,
                        ...target,
                        name: 'Стандарт',
                        routeContractVersion: 5,
                        falconCalculationStandard: true,
                        items: [701, 702].map((id) => ({id, diagnosisConfig: initial})),
                    },
                ]),
            )
        if (command.method === preview)
            return Promise.resolve(parse({...target, itemId: 701, status: 'ready'}))
        return fallback(command, parse, options)
    })
    const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
    const user = userEvent.setup()
    const field = () => screen.getByRole('spinbutton', {name: 'Верхняя частота:'})
    const preset = () => screen.getByRole('combobox', {name: 'Варианты: Верхняя частота:'})
    await waitFor(() => expect(field()).toBeEnabled())
    fireEvent.change(field(), {target: {value: '5100'}})
    await user.click(screen.getByRole('button', {name: /№702/}))
    await screen.findByRole('button', {name: /№702/, current: true})
    expect(field()).toHaveValue(5000)
    await user.click(screen.getByRole('button', {name: /№701/}))
    await screen.findByRole('button', {name: /№701/, current: true})
    expect(field()).toHaveValue(5100)
    expect(preset()).toHaveTextContent('10000 Гц')

    fireEvent.change(field(), {target: {value: '5000'}})
    expect(preset()).toHaveTextContent('10000 Гц')
    const saveButton = screen.getByRole('button', {name: 'Сохранить'})
    expect(saveButton).toBeDisabled()
    await user.click(saveButton)
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(router.state.location.pathname).not.toBe('/routes')
    expect(request.mock.calls.filter(([command]) => command.method === preview)).toHaveLength(1)
    expect(request.mock.calls.some(([command]) => command.method === save)).toBe(false)
})

const calculationStandardMarkers = [
    'std500CalculationStandard',
    'std510CalculationStandard',
    'std3300CalculationStandard',
    'falconCalculationStandard',
] as const

function mockManualCalculation({
    marker = 'std500CalculationStandard',
    duplicate = false,
    coverage = 'ready',
}: {
    marker?: (typeof calculationStandardMarkers)[number]
    duplicate?: boolean
    coverage?: 'ready' | 'initial-uncovered' | 'save-uncovered' | 'stale'
} = {}) {
    persisted = [std500Source()]
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    const preview = apiMethods.previewCalculationStandardFunction
    const save = apiMethods.saveCalculationStandardFunction
    const checks: unknown[] = []
    const saves: unknown[] = []
    const revision = 'A'.repeat(64)
    const current = {
        standard: {
            deviceType: 'AudioCard',
            inputKind: 'Spectrum',
            mode: 'Ordinary',
            upperFreq: 900,
            frequencyBand: 'Low',
            size: 3200,
            avgCount: 1,
            units: 'Accel',
            fulcrumNo: 1,
            direction: 'Vert',
        },
    }
    let rows: {id: number; diagnosisConfig: typeof current; sourceMeasureItemId: number | null}[] =
        [
            {id: 710, diagnosisConfig: current, sourceMeasureItemId: 81},
            {
                id: 711,
                diagnosisConfig: {standard: {...current.standard, direction: 'Axial'}},
                sourceMeasureItemId: null,
            },
        ]
    const uncovered = {
        status: 'uncovered',
        sourceMeasureItemId: null,
        requiredFrequency: 950,
        requiredDuration: 7.84,
        canAddSignal: true,
        coveringSignalUpperFreq: 1000,
        coveringSignalSize: 8192,
    }
    request.mockImplementation(async (command, parse, options) => {
        if (command.method === apiMethods.getCapabilities)
            return parse({
                methods: {
                    [preview]: true,
                    [save]: true,
                    [apiMethods.checkStd3300CalculationFunctionCoverage]: true,
                    [apiMethods.saveStd3300CalculationFunctionChanges]: true,
                    [apiMethods.checkFalconCalculationFunctionCoverage]: true,
                    [apiMethods.saveFalconCalculationFunctionChanges]: true,
                },
            })
        if (command.method === apiMethods.getDiagnosticRoutes)
            return parse([
                {
                    id: 22,
                    uid: 12,
                    measureRouteId: 8,
                    name: 'Стандарт',
                    [marker]: true,
                    routeContractVersion: 5,
                    standardCalculationRevision: saves.length ? 'B'.repeat(64) : revision,
                    items: rows,
                },
            ])
        if (command.method === preview || command.method === save) {
            const data = command.data as {
                diagnosisConfig: typeof current
                allowUncovered?: true
                addCoveringSignal?: true
            }
            const diagnosisConfig = {
                standard: {...data.diagnosisConfig.standard, comment: 'Насос 1В Сп950п;ручная|'},
            }
            const duplicateItemId = duplicate ? 710 : null
            if (command.method === preview) {
                checks.push(command.data)
                return parse({
                    status: 'ready',
                    duplicateItemId,
                    sourceMeasureItemId: 81,
                    diagnosisConfig,
                    ...(coverage === 'initial-uncovered' && uncovered),
                })
            }
            saves.push(command.data)
            if (coverage === 'stale') throw Error('STD500_CALCULATION_ROUTE_CHANGED')
            if (coverage === 'save-uncovered' && !data.addCoveringSignal && !data.allowUncovered)
                return parse({...uncovered, diagnosisConfig, duplicateItemId})
            const itemId = duplicateItemId ?? 810
            const sourceMeasureItemId = data.allowUncovered
                ? null
                : data.addCoveringSignal
                  ? 815
                  : 81
            const row = {id: itemId, diagnosisConfig, sourceMeasureItemId}
            rows = duplicateItemId
                ? rows.map((item) => (item.id === itemId ? row : item))
                : [...rows, row]
            if (data.addCoveringSignal) {
                const source = persisted[0]!
                source.items.push({...source.items[0]!, id: 815})
            }
            return parse({status: 'saved', itemId, diagnosisConfig, sourceMeasureItemId})
        }
        return fallback(command, parse, options)
    })
    return {checks, saves, revision, request}
}

async function openManualCalculationForm() {
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=710')
    await screen.findByRole('button', {name: /№710/, current: true})
    const direction = await screen.findByRole('button', {name: 'Вертикальное'})
    await waitFor(() => expect(direction).toBeEnabled())
    const toolbar = within(screen.getByRole('toolbar', {name: 'Действия расчётного маршрута'}))
    expect(toolbar.getByRole('button', {name: 'Добавить функцию расчета'})).toBeDisabled()
    await user.click(direction)
    const add = toolbar.getByRole('button', {name: 'Добавить функцию расчета'})
    const form = await screen.findByRole('form', {
        name: 'Введите параметры для добавляемой функции',
    })
    return {user, form: within(form), add, router}
}

async function confirmManualCalculationSave(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    const dialog = await screen.findByRole('dialog', {name: 'Сохранить изменения в базе?'})
    await user.click(within(dialog).getByRole('button', {name: 'Да'}))
}

test.each([
    ['std500CalculationStandard', 'STD500'],
    ['std510CalculationStandard', 'STD510'],
    ['std3300CalculationStandard', 'STD3300'],
    ['falconCalculationStandard', 'FALCON'],
] as const)(
    'ручная функция расчёта %s получает ID после общего сохранения',
    async (marker, family) => {
        const {checks, saves, revision, request} = mockManualCalculation({marker})
        const {user, form, add} = await openManualCalculationForm()
        const frequency = form.getByRole('spinbutton', {name: /Верхняя частота/})
        expect(frequency).toHaveValue(8000)
        expect(form.getByRole('spinbutton', {name: /Длина реализации/})).toHaveValue(3200)
        fireEvent.change(frequency, {
            target: {value: '950'},
        })
        await user.type(form.getByRole('textbox', {name: /Комментарий/}), 'ручная')
        await user.click(screen.getByRole('button', {name: 'Свернуть Вертикальное'}))
        expect(add).toBeEnabled()
        await user.click(add)
        expect(saves).toHaveLength(0)
        expect(checks).toEqual([
            expect.objectContaining({
                uid: 12,
                measureRouteId: 8,
                diagnosticRouteId: 22,
                expectedRevision: revision,
                calculationFamily: family,
                diagnosisConfig: {
                    standard: expect.objectContaining({
                        upperFreq: 950,
                        fulcrumNo: 1,
                        direction: 'Vert',
                        input: 'Lin',
                    }),
                },
            }),
        ])
        expect(
            await screen.findByRole('button', {name: /Сп950п.*черновик/i, current: true}),
        ).toBeVisible()
        expect(screen.getByRole('button', {name: /№710/})).toBeDisabled()
        await confirmManualCalculationSave(user)
        expect(await screen.findByRole('button', {name: /950.*№810/})).toBeVisible()
        expect(screen.getByRole('button', {name: /№710/})).toBeVisible()
        expect(saves).toEqual(checks)
        expect(
            request.mock.calls.some(
                ([{method, data}]) =>
                    method === apiMethods.getDiagnosticRoutes &&
                    (data as {ids?: number[]}).ids?.[0] === 22,
            ),
        ).toBe(true)
    },
)

test('ручная функция расчёта заменяет дубликат по согласию и сохраняет его ID', async () => {
    const {checks, saves} = mockManualCalculation({duplicate: true})
    const {user, form, add} = await openManualCalculationForm()
    fireEvent.change(form.getByRole('spinbutton', {name: /Верхняя частота/}), {
        target: {value: '900'},
    })
    const ask = async () => {
        await user.click(add)
        return within(await screen.findByRole('dialog', {name: /есть такая функция. Заменить/}))
    }
    await user.click((await ask()).getByRole('button', {name: 'Нет'}))
    expect(screen.queryByRole('button', {name: /черновик/})).not.toBeInTheDocument()
    await user.click((await ask()).getByRole('button', {name: 'Да'}))
    expect(await screen.findByRole('button', {name: /№710.*черновик/})).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
    expect(screen.queryByRole('button', {name: /черновик/})).not.toBeInTheDocument()
    expect(saves).toHaveLength(0)
    fireEvent.change(screen.getByRole('spinbutton', {name: /Верхняя частота/}), {
        target: {value: '900'},
    })
    await user.click((await ask()).getByRole('button', {name: 'Да'}))
    await confirmManualCalculationSave(user)
    await waitFor(() =>
        expect(screen.queryByRole('button', {name: /черновик/})).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('button', {name: /№710/})).toBeEnabled()
    expect(saves).toEqual([{...(checks[2] as object), replaceItemId: 710}])
})

test('ручная функция расчёта повторно запрашивает согласие, если покрытие пропало перед записью', async () => {
    const {checks, saves} = mockManualCalculation({coverage: 'save-uncovered'})
    const {user, add} = await openManualCalculationForm()
    const measureKey = queryKeys.routesEditor.list(12, false)
    const measurements = await waitFor(() => {
        const measurements = queryClient.getQueryData(measureKey)
        expect(measurements).toBeDefined()
        return measurements
    })
    await user.click(add)
    expect(await screen.findByRole('button', {name: /черновик/})).toBeVisible()
    await confirmManualCalculationSave(user)
    const coverage = await screen.findByRole('dialog', {
        name: 'Нет подходящего измерительного сигнала',
    })
    expect(saves).toEqual(checks)
    expect(queryClient.getQueryData(measureKey)).toEqual(measurements)
    await user.click(within(coverage).getByRole('button', {name: 'Добавить сигнал и сохранить'}))
    expect(await screen.findByRole('button', {name: /№810/})).toBeVisible()
    expect(saves).toEqual([checks[0], {...(checks[0] as object), addCoveringSignal: true}])
    expect(queryClient.getQueryData(measureKey)).toEqual([
        expect.objectContaining({
            id: 8,
            items: expect.arrayContaining([expect.objectContaining({id: 815})]),
        }),
    ])
})

test('ручная функция расчёта сохраняется без сигнала только после согласия', async () => {
    const {checks, saves} = mockManualCalculation({coverage: 'initial-uncovered'})
    const {user, add} = await openManualCalculationForm()
    const ask = async () => {
        await user.click(add)
        return within(
            await screen.findByRole('dialog', {name: 'Нет подходящего измерительного сигнала'}),
        )
    }
    await user.click((await ask()).getByRole('button', {name: 'Отмена'}))
    expect(saves).toHaveLength(0)
    expect(screen.queryByRole('button', {name: /черновик/})).not.toBeInTheDocument()
    await user.click((await ask()).getByRole('button', {name: 'Продолжить без привязки'}))
    expect(await screen.findByRole('button', {name: /черновик/})).toBeVisible()
    expect(saves).toHaveLength(0)
    await confirmManualCalculationSave(user)
    expect(await screen.findByRole('button', {name: /№810/})).toBeVisible()
    expect(saves).toEqual([{...(checks[1] as object), allowUncovered: true}])
})

test('ручная функция расчёта СТД-510 передаёт целую нижнюю границу фазы', async () => {
    const {checks, saves} = mockManualCalculation({marker: 'std510CalculationStandard'})
    const {user, form, add} = await openManualCalculationForm()
    await user.click(form.getByRole('combobox', {name: 'Тип измерения'}))
    await user.click(await screen.findByRole('option', {name: 'Скаляр'}))
    await user.click(form.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(await screen.findByRole('option', {name: 'Фаза'}))
    fireEvent.change(form.getByRole('spinbutton', {name: 'Нижняя:'}), {target: {value: '10.7'}})
    fireEvent.change(form.getByRole('spinbutton', {name: 'Верхняя:'}), {target: {value: '50.6'}})
    await user.click(add)
    expect(await screen.findByRole('button', {name: /СкPhase.*черновик/})).toBeVisible()
    expect(checks).toEqual([
        expect.objectContaining({
            diagnosisConfig: {standard: expect.objectContaining({upperFreq: 10, filterFreq: 50.6})},
        }),
    ])
    await confirmManualCalculationSave(user)
    expect(await screen.findByRole('button', {name: /№810/})).toBeVisible()
    expect(saves).toEqual(checks)
})

test('ручная функция расчёта защищает введённые поля и черновик при смене назначения', async () => {
    const {checks, saves} = mockManualCalculation()
    const {user, form, add, router} = await openManualCalculationForm()
    const field = form.getByRole('spinbutton', {name: /Верхняя частота/})
    fireEvent.change(field, {target: {value: '950'}})
    const leave = async () => {
        await user.click(screen.getByRole('tab', {name: 'Измерительный'}))
        return within(await screen.findByRole('dialog', {name: 'Есть несохранённые изменения'}))
    }
    await user.click((await leave()).getByRole('button', {name: 'Остаться'}))
    expect(field).toHaveValue(950)
    await user.click(add)
    expect(await screen.findByRole('button', {name: /черновик/})).toBeVisible()
    await user.click((await leave()).getByRole('button', {name: 'Перейти без сохранения'}))
    await waitFor(() => expect(router.state.location.search).not.toContain('purpose=diagnostic'))
    expect(checks).toHaveLength(1)
    expect(saves).toHaveLength(0)
})

test('ручная функция расчёта перечитывает конфликт версии без повторной записи', async () => {
    const {request, saves, checks} = mockManualCalculation({coverage: 'stale'})
    const {user, add} = await openManualCalculationForm()
    const report = vi.spyOn(toast, 'error')
    await user.click(add)
    expect(await screen.findByRole('button', {name: /черновик/})).toBeVisible()
    await confirmManualCalculationSave(user)
    await waitFor(() =>
        expect(report).toHaveBeenCalledWith(
            'Состав расчётного маршрута изменился. Проверьте обновлённый маршрут.',
        ),
    )
    await waitFor(() => expect(add).toBeEnabled())
    expect(screen.queryByRole('button', {name: /черновик/})).not.toBeInTheDocument()
    expect(saves).toHaveLength(1)
    expect(
        request.mock.calls.filter(([{method}]) => method === apiMethods.getDiagnosticRoutes),
    ).toHaveLength(2)
    await user.click(add)
    expect(checks[1]).toMatchObject({expectedRevision: 'B'.repeat(64)})
    expect(saves).toHaveLength(1)
})

function mockCalculationFulcrumRoute(
    existing: boolean,
    configured: number[],
    conflict = false,
    neighbor = false,
    family?: 'STD500' | 'STD510' | 'STD3300' | 'FALCON',
    copyPaste = false,
    load?: 'available' | 'old-etalon' | 'large-opora',
) {
    persisted = [std500Source()]
    localStorage.setItem('diez:measure-route:1:12', '8')
    const preview = apiMethods.previewCalculationStandardFulcrum
    const save = apiMethods.saveCalculationStandardFulcrums
    const previews: unknown[] = []
    const loadPreviews: unknown[] = []
    const saves: unknown[] = []
    const revision = 'A'.repeat(64)
    const planRevision = (number: number, direction?: string) =>
        (number * 4 + ['Horz', 'Vert', 'Axial'].indexOf(direction ?? '') + 1)
            .toString(16)
            .padStart(64, '0')
            .toUpperCase()
    const config = (fulcrumNo: number, upperFreq: number, direction = 'Vert') => ({
        standard: {
            deviceType: 'AudioCard',
            inputKind: 'Spectrum',
            mode: 'Ordinary',
            upperFreq,
            frequencyBand: 'High',
            size: 1600,
            avgCount: 1,
            units: 'Accel',
            fulcrumNo,
            direction,
        },
    })
    let rows = existing
        ? [
              {id: 710, diagnosisConfig: config(3, 5000)},
              {id: 711, diagnosisConfig: config(1, 2000)},
              ...(family ? [{id: 712, diagnosisConfig: config(1, 7000, 'Axial')}] : []),
              ...(copyPaste ? [{id: 713, diagnosisConfig: config(1000, 9000, 'Tacho')}] : []),
          ]
        : []
    const importedFulcrum = load === 'large-opora' ? 1001 : 77
    const imported = [{id: 910, diagnosisConfig: config(importedFulcrum, 1200)}]
    type SourceConfigs = ReturnType<typeof config>[]
    const generate = (fulcrumNo: number, direction?: string, sourceConfigs?: SourceConfigs) =>
        sourceConfigs?.map(({standard}) => ({
            diagnosisConfig: {
                standard: {...standard, fulcrumNo, direction: direction ?? standard.direction},
            },
        })) ??
        (direction ? [direction] : family ? ['Horz', 'Vert', 'Axial'] : ['Vert']).map((axis) => ({
            diagnosisConfig: config(fulcrumNo, direction ? 4000 : 1000, axis),
        }))
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation(async (command, parse, options) => {
        if (command.method === apiMethods.getCapabilities)
            return parse({
                ...(family && {calculationStandardDirections: true}),
                ...(copyPaste && {calculationStandardGroupPaste: true}),
                methods: {
                    [apiMethods.createStd500StandardCalculationRoute]: true,
                    [apiMethods.deleteStd500CalculationFunctions]: true,
                    [preview]: true,
                    [save]: true,
                    ...(load && {[apiMethods.previewCalculationRouteLoad]: true}),
                },
            })
        if (command.iface === apiIfaces.unit && command.method === apiMethods.getList)
            return parse([{...unitWithNumbers(12, configured), unitid: '123', name: 'Насос'}])
        if (command.method === apiMethods.getDiagnosticRoutes) {
            const route = {
                id: 22,
                uid: 12,
                measureRouteId: 8,
                name: 'Стандарт',
                [{
                    STD500: 'std500CalculationStandard',
                    STD510: 'std510CalculationStandard',
                    STD3300: 'std3300CalculationStandard',
                    FALCON: 'falconCalculationStandard',
                }[family ?? 'STD500']]: true,
                routeContractVersion: 5,
                standardCalculationRevision: saves.length ? 'B'.repeat(64) : revision,
                items: rows,
            }
            return parse([
                ...(rows.length ? [route] : []),
                ...(neighbor
                    ? [
                          {
                              ...route,
                              id: 23,
                              name: 'Другой',
                              items: [{id: 910, diagnosisConfig: config(7, 1000)}],
                          },
                      ]
                    : []),
            ])
        }
        if (load && command.method === apiMethods.previewCalculationRouteLoad) {
            const input = command.data as {source: unknown; diagnosticRouteId: number | null}
            loadPreviews.push(command.data)
            if (load === 'old-etalon') throw Error('STD500_CALCULATION_LOAD_ETALON_UNAVAILABLE')
            return parse({
                uid: 12,
                measureRouteId: 8,
                diagnosticRouteId: input.diagnosticRouteId,
                source: input.source,
                planRevision: planRevision(importedFulcrum),
                outOfRangeFulcrums: [importedFulcrum],
                items: imported,
            })
        }
        if (command.method === preview) {
            const input = command.data as {
                fulcrumNo: number
                diagnosticRouteId: number | null
                direction?: string
                sourceConfigs?: SourceConfigs
            }
            previews.push(command.data)
            return parse({
                uid: 12,
                measureRouteId: 8,
                diagnosticRouteId: input.diagnosticRouteId,
                fulcrumNo: input.fulcrumNo,
                planRevision: planRevision(input.fulcrumNo, input.direction),
                ...(input.direction && {direction: input.direction}),
                items: generate(input.fulcrumNo, input.direction, input.sourceConfigs),
            })
        }
        if (command.method === save) {
            saves.push(command.data)
            if (conflict) throw Error('STD500_CALCULATION_ROUTE_CHANGED')
            const {fulcrums, routeLoad} = command.data as {
                fulcrums: {fulcrumNo: number; direction?: string; sourceConfigs?: SourceConfigs}[]
                routeLoad?: unknown
            }
            if (routeLoad) rows = imported
            for (const [index, {fulcrumNo, direction, sourceConfigs}] of fulcrums.entries()) {
                rows = [
                    ...rows.filter(
                        ({diagnosisConfig: {standard}}) =>
                            standard.fulcrumNo !== fulcrumNo ||
                            (direction !== undefined && standard.direction !== direction),
                    ),
                    ...generate(fulcrumNo, direction, sourceConfigs).map((item, indexInGroup) => ({
                        id: (family ? 810 + index * 3 : 810 + index) + indexInGroup,
                        ...item,
                    })),
                ]
            }
            return parse({uid: 12, measureRouteId: 8, diagnosticRouteId: 22, saved: true})
        }
        return fallback(command, parse, options)
    })
    return {previews, loadPreviews, saves, revision, planRevision}
}

test.each(['STD500', 'STD510', 'STD3300', 'FALCON'] as const)(
    '%s добавляет и заменяет штатные расчётные функции выбранного направления',
    async (family) => {
        const exchange = mockCalculationFulcrumRoute(true, [1, 3], false, false, family)
        const user = userEvent.setup()
        open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
        const selectFulcrum = async () => {
            await user.click(await screen.findByRole('button', {name: 'Опора 1'}))
            return screen.findByRole('combobox', {name: 'Выберите направление измерения'})
        }
        const add = () =>
            within(screen.getByRole('toolbar', {name: 'Действия расчётного маршрута'})).getByRole(
                'button',
                {name: 'Добавить маршрут направления'},
            )

        expect(await selectFulcrum()).toHaveTextContent('Горизонтальное')
        await waitFor(() => expect(add()).toBeEnabled())
        await user.click(add())
        await screen.findByRole('button', {name: 'Горизонтальное', current: true})
        await user.click(await selectFulcrum())
        await user.click(screen.getByRole('option', {name: 'Вертикальное'}))
        await user.click(add())
        const replacement = () =>
            within(screen.getByRole('dialog', {name: /На опоре 1 есть маршрут для направления/}))
        await user.click(replacement().getByRole('button', {name: 'Нет'}))
        expect(exchange.previews).toHaveLength(1)
        await user.click(add())
        await user.click(replacement().getByRole('button', {name: 'Да'}))
        await screen.findByRole('button', {name: 'Вертикальное', current: true})
        expect(exchange.saves).toHaveLength(0)
        expect(exchange.previews).toEqual([
            expect.objectContaining({fulcrumNo: 1, direction: 'Horz', calculationFamily: family}),
            expect.objectContaining({fulcrumNo: 1, direction: 'Vert', calculationFamily: family}),
        ])

        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        const save = within(screen.getByRole('dialog', {name: 'Сохранить изменения в базе?'}))
        await user.click(save.getByRole('button', {name: 'Да'}))
        await waitFor(() => expect(exchange.saves).toHaveLength(1))
        await waitFor(() =>
            expect(screen.getByRole('button', {name: 'Отменить изменения'})).toBeDisabled(),
        )
        expect(screen.getByRole('button', {name: 'Вертикальное', current: true})).toBeVisible()
        expect(screen.getByRole('button', {name: 'Горизонтальное'})).toBeVisible()
        expect(screen.getByRole('button', {name: 'Опора 3'})).toBeVisible()
        await user.click(screen.getByRole('button', {name: 'Раскрыть Осевое'}))
        expect(screen.getByRole('button', {name: /№712/})).toBeVisible()
        expect(exchange.saves[0]).toMatchObject({
            calculationFamily: family,
            fulcrums: ['Horz', 'Vert'].map((direction) => ({
                fulcrumNo: 1,
                direction,
                expectedPlanRevision: exchange.planRevision(1, direction),
            })),
        })
    },
)

test('записывает всю опору и более позднюю замену её направления одним запросом', async () => {
    const exchange = mockCalculationFulcrumRoute(true, [1, 3], false, false, 'STD500')
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    const addFulcrum = await screen.findByRole('button', {name: 'Добавить маршрут опоры'})
    await user.click(addFulcrum)
    const form = within(await screen.findByRole('form', {name: 'Добавить маршрут опоры'}))
    await form.findByRole('combobox', {name: 'Выбрать опору'})
    await user.click(form.getByRole('button', {name: 'Добавить маршрут опоры'}))
    const confirmOpora = within(screen.getByRole('dialog', {name: /На опоре 1 есть маршрут/}))
    await user.click(confirmOpora.getByRole('button', {name: 'Да'}))

    const direction = await screen.findByRole('combobox', {name: 'Выберите направление измерения'})
    expect(direction).toHaveTextContent('Горизонтальное')
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут направления'}))
    const replacement = within(
        screen.getByRole('dialog', {name: /На опоре 1 есть маршрут для направления/}),
    )
    await user.click(replacement.getByRole('button', {name: 'Да'}))
    await screen.findByRole('button', {name: 'Горизонтальное', current: true})
    expect(exchange.saves).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    const save = within(screen.getByRole('dialog', {name: 'Сохранить изменения в базе?'}))
    await user.click(save.getByRole('button', {name: 'Да'}))
    expect(await screen.findByText('Стандартные наборы сохранены.')).toBeVisible()
    expect(exchange.saves).toEqual([
        expect.objectContaining({
            fulcrums: [
                {fulcrumNo: 1, expectedPlanRevision: exchange.planRevision(1)},
                {
                    fulcrumNo: 1,
                    direction: 'Horz',
                    expectedPlanRevision: exchange.planRevision(1, 'Horz'),
                },
            ],
        }),
    ])
    expect(await screen.findByRole('button', {name: 'Горизонтальное', current: true})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Осевое'})).toBeVisible()
})

test('на сервере без поддержки направлений сохраняется команда добавления целой опоры', async () => {
    mockCalculationFulcrumRoute(true, [1, 3])
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    expect(await screen.findByRole('button', {name: 'Добавить маршрут опоры'})).toBeEnabled()
    await user.click(await screen.findByRole('button', {name: 'Опора 1'}))
    expect(screen.getByRole('button', {name: 'Опора 1', current: true})).toBeVisible()
    expect(
        screen.queryByRole('button', {name: 'Добавить маршрут направления'}),
    ).not.toBeInTheDocument()
    expect(
        screen.queryByRole('combobox', {name: 'Выберите направление измерения'}),
    ).not.toBeInTheDocument()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    expect(await screen.findByRole('menuitem', {name: 'Удалить маршрут опоры'})).toBeVisible()
    expect(
        screen.queryByRole('menuitem', {name: 'Копировать маршрут опоры'}),
    ).not.toBeInTheDocument()
})

test.each(['STD500', 'STD510', 'STD3300', 'FALCON'] as const)(
    '%s хранит разные буферы веток и применяет последнюю вставку при сохранении',
    async (family) => {
        const exchange = mockCalculationFulcrumRoute(true, [1, 3], false, false, family, true)
        const user = userEvent.setup()
        const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
        await screen.findByRole('button', {name: 'Добавить маршрут опоры'})
        const source = screen.getByRole('button', {name: 'Опора 1'})
        const destination = screen.getByRole('button', {name: 'Опора 3'})
        const command = async (target: HTMLElement, name: string) => {
            fireEvent.contextMenu(target)
            await user.click(await screen.findByRole('menuitem', {name}))
        }
        await command(source, 'Копировать маршрут опоры')
        await command(
            screen.getByRole('button', {name: 'Осевое'}),
            'Копировать маршрут направления',
        )
        await user.click(screen.getByRole('button', {name: 'Раскрыть Осевое'}))
        await user.click(screen.getByRole('button', {name: /№712/}))
        await waitFor(() => expect(router.state.location.search).toContain('function=712'))

        const destinationDirection = screen.getAllByRole('button', {name: 'Вертикальное'}).at(-1)!
        const pasteDirection = () => command(destinationDirection, 'Вставить маршрут направления')
        const duplicate = () =>
            within(screen.getByRole('dialog', {name: /На опоре 3 есть маршрут/}))
        await pasteDirection()
        await user.click(duplicate().getByRole('button', {name: 'Нет'}))
        expect(exchange.previews).toHaveLength(0)
        expect(router.state.location.search).toContain('function=712')
        await pasteDirection()
        await user.click(duplicate().getByRole('button', {name: 'Да'}))
        await screen.findByRole('button', {name: 'Вертикальное', current: true})
        expect(router.state.location.search).not.toContain('function=')
        expect(
            screen.queryByRole('dialog', {name: 'Есть несохранённые изменения'}),
        ).not.toBeInTheDocument()
        await command(destination, 'Вставить маршрут опоры')
        await user.click(duplicate().getByRole('button', {name: 'Да'}))
        await screen.findByRole('button', {name: 'Опора 3', current: true})
        const snapshot = (direction: string, upperFreq: number) => ({
            standard: expect.objectContaining({direction, upperFreq, fulcrumNo: 1}),
        })
        expect(exchange.previews).toEqual([
            expect.objectContaining({
                fulcrumNo: 3,
                direction: 'Vert',
                sourceConfigs: [snapshot('Axial', 7000)],
            }),
            expect.objectContaining({
                fulcrumNo: 3,
                sourceConfigs: [snapshot('Vert', 2000), snapshot('Axial', 7000)],
            }),
        ])
        expect(exchange.saves).toHaveLength(0)
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        const save = within(screen.getByRole('dialog', {name: 'Сохранить изменения в базе?'}))
        await user.click(save.getByRole('button', {name: 'Да'}))
        await waitFor(() =>
            expect(screen.getByRole('button', {name: 'Отменить изменения'})).toBeDisabled(),
        )
        expect(exchange.saves).toEqual([
            expect.objectContaining({
                calculationFamily: family,
                fulcrums: [
                    expect.objectContaining({
                        fulcrumNo: 3,
                        direction: 'Vert',
                        sourceConfigs: [snapshot('Axial', 7000)],
                    }),
                    expect.objectContaining({
                        fulcrumNo: 3,
                        sourceConfigs: [snapshot('Vert', 2000), snapshot('Axial', 7000)],
                    }),
                ],
            }),
        ])
    },
)

test('копирует ещё не сохранённое направление и вставляет в тахометр опоры 1000', async () => {
    const exchange = mockCalculationFulcrumRoute(true, [1, 3], false, false, 'STD500', true)
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    await user.click(await screen.findByRole('button', {name: 'Опора 1'}))
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут направления'}))
    const draft = await screen.findByRole('button', {name: 'Горизонтальное', current: true})
    fireEvent.contextMenu(draft)
    await user.click(await screen.findByRole('menuitem', {name: 'Копировать маршрут направления'}))
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Тахометр'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Вставить маршрут направления'}))
    const replace = within(screen.getByRole('dialog', {name: /На опоре 1000 есть маршрут/}))
    await user.click(replace.getByRole('button', {name: 'Да'}))
    await screen.findByRole('button', {name: 'Тахометр', current: true})
    expect(screen.queryByRole('button', {name: 'Добавить функцию расчета'})).not.toBeInTheDocument()
    expect(exchange.previews[1]).toMatchObject({
        fulcrumNo: 1000,
        direction: 'Tacho',
        sourceConfigs: [{standard: {fulcrumNo: 1, direction: 'Horz', upperFreq: 4000}}],
    })
    expect(exchange.saves).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
    expect(screen.queryByRole('button', {name: 'Горизонтальное'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: /№713/})).toBeVisible()
})

test('переносит буфер черновика в тот же расчётный маршрут после первого сохранения', async () => {
    const exchange = mockCalculationFulcrumRoute(false, [1], false, false, 'STD500', true)
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic')
    const full = within(
        await screen.findByRole('dialog', {name: 'Маршрут расчёта отсутствует. Создать?'}),
    )
    await user.click(full.getByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Добавить маршрут опоры'}))
    const form = within(await screen.findByRole('form', {name: 'Добавить маршрут опоры'}))
    await form.findByRole('combobox', {name: 'Выбрать опору'})
    await user.click(form.getByRole('button', {name: 'Добавить маршрут опоры'}))
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'Горизонтальное'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Копировать маршрут направления'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    const save = within(screen.getByRole('dialog', {name: 'Сохранить изменения в базе?'}))
    await user.click(save.getByRole('button', {name: 'Да'}))
    await waitFor(() => expect(router.state.location.search).toContain('route=22'))
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'Вертикальное'}))
    const paste = await screen.findByRole('menuitem', {name: 'Вставить маршрут направления'})
    expect(paste).not.toHaveAttribute('aria-disabled', 'true')
    expect(exchange.saves).toHaveLength(1)
})

test('очищает буфер при переходе к другому расчётному маршруту', async () => {
    mockCalculationFulcrumRoute(true, [1, 3], false, true, 'STD500', true)
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    await screen.findByRole('button', {name: 'Добавить маршрут опоры'})
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Копировать маршрут опоры'}))
    const selectRoute = async (label: string) => {
        await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
        await user.click(screen.getByRole('option', {name: label}))
    }
    await selectRoute('Другой · СТД-500')
    await waitFor(() => expect(router.state.location.search).toContain('route=23'))
    await selectRoute('Стандарт · СТД-500')
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'Опора 1'}))
    expect(await screen.findByRole('menuitem', {name: 'Вставить маршрут опоры'})).toHaveAttribute(
        'aria-disabled',
        'true',
    )
})

test.each([
    ['STD500', 'working'],
    ['STD510', 'etalon'],
    ['STD3300', 'working'],
    ['FALCON', 'etalon'],
] as const)(
    '%s загружает расчётный состав источника %s только после подтверждений и сохранения',
    async (family, sourceKind) => {
        const exchange = mockCalculationFulcrumRoute(
            true,
            [1, 3],
            false,
            false,
            family,
            true,
            'available',
        )
        const user = userEvent.setup()
        open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
        await user.click(await screen.findByRole('button', {name: 'Загрузить расчётный маршрут'}))
        const picker = within(
            await screen.findByRole('dialog', {name: 'Загрузить расчётный маршрут'}),
        )
        expect(picker.getByRole('tab', {name: 'Рабочая база'})).toHaveAttribute(
            'aria-selected',
            'true',
        )
        if (sourceKind === 'etalon') {
            await user.click(picker.getByRole('tab', {name: 'База эталонов'}))
            await user.click(await picker.findByRole('button', {name: 'Эталон'}))
            await user.click(await screen.findByRole('option', {name: 'Эталон насоса (31)'}))
        } else {
            await user.click(await picker.findByRole('button', {name: 'Агрегат источника'}))
            await user.click(await screen.findByRole('option', {name: 'Насос'}))
        }
        await user.click(picker.getByRole('button', {name: 'Загрузить'}))
        const yes = async (name: RegExp) => {
            const dialog = within(await screen.findByRole('dialog', {name}))
            await user.click(dialog.getByRole('button', {name: 'Да'}))
        }
        await yes(/Заменить расчётный маршрут/)
        expect(screen.queryByRole('button', {name: 'Опора 77'})).not.toBeInTheDocument()
        await yes(/Опоры отсутствуют у агрегата/)
        expect(await screen.findByRole('button', {name: 'Опора 77'})).toBeVisible()
        expect(screen.queryByRole('button', {name: 'Опора 1'})).not.toBeInTheDocument()
        expect(exchange.saves).toHaveLength(0)
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await yes(/Сохранить изменения в базе/)
        await waitFor(() =>
            expect(screen.getByRole('button', {name: 'Отменить изменения'})).toBeDisabled(),
        )
        const source =
            sourceKind === 'working' ? {kind: 'working', uid: 12} : {kind: 'etalon', etalonId: 31}
        expect(exchange.loadPreviews[0]).toMatchObject({calculationFamily: family, source})
        expect(exchange.saves).toEqual([
            expect.objectContaining({
                fulcrums: [],
                routeLoad: {
                    source,
                    expectedPlanRevision: exchange.planRevision(77),
                    allowOutOfRange: true,
                },
            }),
        ])
        expect(screen.getByRole('button', {name: 'Опора 77'})).toBeVisible()
    },
)

test('выбор базы сбрасывает выбранный агрегат, старый эталон оставляет черновик прежним', async () => {
    const exchange = mockCalculationFulcrumRoute(
        true,
        [1, 3],
        false,
        false,
        'STD500',
        true,
        'old-etalon',
    )
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    await user.click(await screen.findByRole('button', {name: 'Опора 1'}))
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут направления'}))
    await screen.findByRole('button', {name: 'Горизонтальное', current: true})
    await user.click(
        within(screen.getByRole('navigation', {name: 'Функции маршрута'})).getByRole('button', {
            name: 'Насос',
        }),
    )
    await user.click(screen.getByRole('button', {name: 'Загрузить расчётный маршрут'}))
    const picker = within(screen.getByRole('dialog', {name: 'Загрузить расчётный маршрут'}))
    await user.click(picker.getByRole('button', {name: 'Агрегат источника'}))
    await user.click(await screen.findByRole('option', {name: 'Вентилятор'}))
    expect(picker.getByRole('button', {name: 'Загрузить'})).toBeEnabled()
    await user.click(picker.getByRole('tab', {name: 'База эталонов'}))
    expect(picker.getByRole('button', {name: 'Загрузить'})).toBeDisabled()
    await user.click(await picker.findByRole('button', {name: 'Эталон'}))
    await user.click(await screen.findByRole('option', {name: 'Эталон насоса (31)'}))
    await user.click(picker.getByRole('button', {name: 'Загрузить'}))
    expect(
        await screen.findByText('В этом эталоне нет сохранённого расчётного маршрута.'),
    ).toBeVisible()
    expect(exchange.loadPreviews).toEqual([
        expect.objectContaining({source: {kind: 'etalon', etalonId: 31}}),
    ])
    await user.click(picker.getByRole('button', {name: 'Отмена'}))
    expect(screen.getByRole('button', {name: 'Горизонтальное'})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Отменить изменения'})).toBeEnabled()
    expect(exchange.saves).toHaveLength(0)
})

test('отказы сохраняют прежний черновик, подтверждённая загрузка заменяет его до новых правок', async () => {
    const exchange = mockCalculationFulcrumRoute(
        true,
        [1, 2, 3],
        false,
        false,
        'STD500',
        true,
        'available',
    )
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    await user.click(await screen.findByRole('button', {name: 'Добавить маршрут опоры'}))
    const addFulcrum = within(await screen.findByRole('form', {name: 'Добавить маршрут опоры'}))
    await user.click(await addFulcrum.findByRole('combobox', {name: 'Выбрать опору'}))
    await user.click(screen.getByRole('option', {name: 'Опора 2'}))
    await user.click(addFulcrum.getByRole('button', {name: 'Добавить маршрут опоры'}))
    await screen.findByRole('button', {name: 'Опора 2', current: true})
    await user.click(
        within(screen.getByRole('navigation', {name: 'Функции маршрута'})).getByRole('button', {
            name: 'Насос',
        }),
    )
    await user.click(screen.getByRole('button', {name: 'Загрузить расчётный маршрут'}))
    const picker = () => within(screen.getByRole('dialog', {name: 'Загрузить расчётный маршрут'}))
    const decision = async (name: RegExp, answer: 'Да' | 'Нет') =>
        user.click(
            within(await screen.findByRole('dialog', {name})).getByRole('button', {name: answer}),
        )
    await user.click(picker().getByRole('button', {name: 'Агрегат источника'}))
    await user.click(await screen.findByRole('option', {name: 'Вентилятор'}))

    await user.click(picker().getByRole('button', {name: 'Загрузить'}))
    await decision(/Заменить расчётный маршрут/, 'Нет')
    await user.click(picker().getByRole('button', {name: 'Загрузить'}))
    await decision(/Заменить расчётный маршрут/, 'Да')
    await decision(/Опоры отсутствуют у агрегата/, 'Нет')
    await user.click(picker().getByRole('button', {name: 'Отмена'}))
    expect(screen.getByRole('button', {name: 'Опора 2'})).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Опора 77'})).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', {name: 'Загрузить расчётный маршрут'}))
    await user.click(picker().getByRole('button', {name: 'Агрегат источника'}))
    await user.click(await screen.findByRole('option', {name: 'Вентилятор'}))
    await user.click(picker().getByRole('button', {name: 'Загрузить'}))
    await decision(/Заменить расчётный маршрут/, 'Да')
    await decision(/Опоры отсутствуют у агрегата/, 'Да')
    await user.click(await screen.findByRole('button', {name: 'Опора 77'}))
    expect(screen.queryByRole('button', {name: 'Опора 2'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут направления'}))
    await screen.findByRole('button', {name: 'Горизонтальное', current: true})
    expect(exchange.saves).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await decision(/Сохранить изменения в базе/, 'Да')
    expect(await screen.findByText('Расчётный маршрут сохранён.')).toBeVisible()
    expect(exchange.saves).toEqual([
        expect.objectContaining({
            fulcrums: [
                {
                    fulcrumNo: 77,
                    direction: 'Horz',
                    expectedPlanRevision: exchange.planRevision(77, 'Horz'),
                },
            ],
            routeLoad: {
                source: {kind: 'working', uid: 13},
                expectedPlanRevision: exchange.planRevision(77),
                allowOutOfRange: true,
            },
        }),
    ])
    expect(await screen.findByRole('button', {name: 'Горизонтальное', current: true})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Вертикальное'})).toBeVisible()
})

test('загрузка опоры 1001 в пустое определение создаёт заголовок только при сохранении', async () => {
    const exchange = mockCalculationFulcrumRoute(
        false,
        [1],
        false,
        false,
        'STD500',
        true,
        'large-opora',
    )
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic')
    const yes = async (name: RegExp) =>
        user.click(
            within(await screen.findByRole('dialog', {name})).getByRole('button', {name: 'Да'}),
        )
    const create = within(
        await screen.findByRole('dialog', {name: 'Маршрут расчёта отсутствует. Создать?'}),
    )
    await user.click(create.getByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Загрузить расчётный маршрут'}))
    const picker = within(screen.getByRole('dialog', {name: 'Загрузить расчётный маршрут'}))
    await user.click(picker.getByRole('button', {name: 'Агрегат источника'}))
    await user.click(await screen.findByRole('option', {name: 'Вентилятор'}))
    await user.click(picker.getByRole('button', {name: 'Загрузить'}))
    await yes(/Заменить расчётный маршрут/)
    await yes(/Опоры отсутствуют у агрегата/)
    expect(await screen.findByRole('button', {name: 'Опора 1001'})).toBeVisible()
    expect(router.state.location.search).not.toContain('route=22')
    expect(exchange.saves).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await yes(/Сохранить изменения в базе/)
    await waitFor(() => expect(router.state.location.search).toContain('route=22'))
    expect(exchange.saves).toEqual([
        expect.objectContaining({diagnosticRouteId: null, expectedRevision: null, fulcrums: []}),
    ])
})

test('стандарт для опоры по номеру доступен из пустого маршрута после отказа от полного', async () => {
    const exchange = mockCalculationFulcrumRoute(false, [])
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic')
    const full = await screen.findByRole('dialog', {name: 'Маршрут расчёта отсутствует. Создать?'})
    await user.click(within(full).getByRole('button', {name: 'Нет'}))
    const add = await screen.findByRole('button', {name: 'Добавить маршрут опоры'})
    await waitFor(() => expect(add).toBeEnabled())
    await user.click(add)
    const form = within(await screen.findByRole('form', {name: 'Добавить маршрут опоры'}))
    const number = await form.findByRole('spinbutton', {name: 'Номер опоры'})
    fireEvent.change(number, {target: {value: '1001'}})
    await user.click(form.getByRole('button', {name: 'Добавить маршрут опоры'}))
    expect(exchange.previews).toHaveLength(0)
    fireEvent.change(number, {target: {value: '77'}})
    await user.click(form.getByRole('button', {name: 'Добавить маршрут опоры'}))
    expect(await screen.findByRole('button', {name: 'Опора 77', current: true})).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Раскрыть Вертикальное'}))
    expect(exchange.saves).toHaveLength(0)
    expect(router.state.location.search).not.toContain('route=22')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    const confirm = () => within(screen.getByRole('dialog', {name: 'Сохранить изменения в базе?'}))
    await user.click(confirm().getByRole('button', {name: 'Нет'}))
    expect(screen.getByRole('button', {name: 'Опора 77', current: true})).toBeVisible()
    expect(exchange.saves).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await user.click(confirm().getByRole('button', {name: 'Да'}))
    await waitFor(() => expect(router.state.location.search).toContain('route=22'))
    expect(await screen.findByRole('button', {name: 'Опора 77', current: true})).toBeVisible()
    expect(await screen.findByRole('button', {name: /№810/})).toBeVisible()
    expect(exchange.saves).toEqual([
        {
            uid: 12,
            measureRouteId: 8,
            diagnosticRouteId: null,
            expectedRevision: null,
            calculationFamily: 'STD500',
            fulcrums: [{fulcrumNo: 77, expectedPlanRevision: exchange.planRevision(77)}],
        },
    ])
})

test('стандарт для опоры допускает ручной номер при сбое загрузки конфигурации', async () => {
    const exchange = mockCalculationFulcrumRoute(true, [1])
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation((command, parse, options) => {
        if (command.iface === apiIfaces.unit && command.method === apiMethods.getList)
            return Promise.reject(Error('TIMEOUT'))
        return fallback(command, parse, options)
    })
    const report = vi.spyOn(toast, 'error')
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    await user.click(await screen.findByRole('button', {name: 'Добавить маршрут опоры'}))
    const form = within(await screen.findByRole('form', {name: 'Добавить маршрут опоры'}))
    await waitFor(() =>
        expect(report).toHaveBeenCalledWith(
            'Не удалось загрузить список опор. Укажите номер вручную.',
        ),
    )
    fireEvent.change(form.getByRole('spinbutton', {name: 'Номер опоры'}), {target: {value: '77'}})
    await user.click(form.getByRole('button', {name: 'Добавить маршрут опоры'}))
    expect(await screen.findByRole('button', {name: 'Опора 77', current: true})).toBeVisible()
    expect(exchange.previews).toHaveLength(1)
    expect(exchange.saves).toHaveLength(0)
})

test('стандарт для опоры защищает черновик, собирает несколько опор и подтверждает дубликат', async () => {
    const exchange = mockCalculationFulcrumRoute(true, [1, 2, 3])
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    const button = () => screen.getByRole('button', {name: 'Добавить маршрут опоры'})
    await screen.findByRole('button', {name: 'Опора 3'})
    await waitFor(() => expect(button()).toBeEnabled())
    const form = () => within(screen.getByRole('form', {name: 'Добавить маршрут опоры'}))
    const openForm = async () => {
        await user.click(button())
        await form().findByRole('combobox', {name: 'Выбрать опору'})
    }
    const submit = () => user.click(form().getByRole('button', {name: 'Добавить маршрут опоры'}))
    await openForm()
    await submit()
    const duplicate = () =>
        within(screen.getByRole('dialog', {name: 'На опоре 1 есть маршрут. Заменить?'}))
    await user.click(duplicate().getByRole('button', {name: 'Нет'}))
    expect(exchange.previews).toHaveLength(0)
    await submit()
    await user.click(duplicate().getByRole('button', {name: 'Да'}))
    await screen.findByRole('button', {name: 'Опора 1', current: true})
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Удалить функцию'})).toBeDisabled()
    await user.click(
        within(screen.getByRole('navigation', {name: 'Функции маршрута'})).getByRole('button', {
            name: 'Насос',
        }),
    )
    await openForm()
    await submit()
    await user.click(duplicate().getByRole('button', {name: 'Отмена'}))
    expect(exchange.previews).toHaveLength(1)
    await user.click(form().getByRole('combobox', {name: 'Выбрать опору'}))
    await user.click(screen.getByRole('option', {name: 'Опора 2'}))
    await submit()
    await screen.findByRole('button', {name: 'Опора 2', current: true})
    expect(exchange.saves).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await user.click(
        within(screen.getByRole('dialog', {name: 'Сохранить изменения в базе?'})).getByRole(
            'button',
            {name: 'Да'},
        ),
    )
    await waitFor(() => expect(exchange.saves).toHaveLength(1))
    await screen.findByRole('button', {name: 'Опора 1', current: true})
    expect(exchange.saves[0]).toEqual({
        uid: 12,
        measureRouteId: 8,
        diagnosticRouteId: 22,
        expectedRevision: exchange.revision,
        calculationFamily: 'STD500',
        fulcrums: [1, 2].map((fulcrumNo) => ({
            fulcrumNo,
            expectedPlanRevision: exchange.planRevision(fulcrumNo),
        })),
    })
    expect(
        screen.getAllByRole('button', {name: /^Опора [123]$/}).map((row) => row.textContent),
    ).toEqual(['Опора 1', 'Опора 2', 'Опора 3'])
})

test('стандарт для опоры сохраняет черновик после конфликта до явной отмены', async () => {
    const exchange = mockCalculationFulcrumRoute(true, [2], true)
    const error = vi.spyOn(toast, 'error')
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    await user.click(await screen.findByRole('button', {name: 'Добавить маршрут опоры'}))
    const form = within(await screen.findByRole('form', {name: 'Добавить маршрут опоры'}))
    await form.findByRole('combobox', {name: 'Выбрать опору'})
    await user.click(form.getByRole('button', {name: 'Добавить маршрут опоры'}))
    await screen.findByRole('button', {name: 'Опора 2', current: true})
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await user.click(
        within(screen.getByRole('dialog', {name: 'Сохранить изменения в базе?'})).getByRole(
            'button',
            {name: 'Да'},
        ),
    )
    await waitFor(() =>
        expect(error).toHaveBeenCalledWith(
            'Состав расчётного маршрута изменился. Проверьте обновлённый маршрут.',
        ),
    )
    expect(screen.getByRole('button', {name: 'Опора 2', current: true})).toBeVisible()
    expect(exchange.saves).toHaveLength(1)
    const cancel = screen.getByRole('button', {name: 'Отменить изменения'})
    await waitFor(() => expect(cancel).toBeEnabled())
    await user.click(cancel)
    expect(screen.queryByRole('button', {name: 'Опора 2'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Опора 1'})).toBeVisible()
    expect(exchange.saves).toHaveLength(1)
})

test('стандарт для опоры отбрасывает черновик при подтверждённом переходе в соседний маршрут', async () => {
    const exchange = mockCalculationFulcrumRoute(true, [2], false, true)
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    await user.click(await screen.findByRole('button', {name: 'Добавить маршрут опоры'}))
    const form = within(await screen.findByRole('form', {name: 'Добавить маршрут опоры'}))
    await form.findByRole('combobox', {name: 'Выбрать опору'})
    await user.click(form.getByRole('button', {name: 'Добавить маршрут опоры'}))
    await screen.findByRole('button', {name: 'Опора 2', current: true})
    await user.click(screen.getByRole('combobox', {name: 'Маршрут агрегата'}))
    await user.click(screen.getByRole('option', {name: 'Другой · СТД-500'}))
    const guard = within(await screen.findByRole('dialog', {name: 'Есть несохранённые изменения'}))
    await user.click(guard.getByRole('button', {name: 'Перейти без сохранения'}))
    await waitFor(() => expect(router.state.location.search).toContain('route=23'))
    expect(await screen.findByRole('button', {name: 'Опора 7'})).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Опора 2'})).not.toBeInTheDocument()
    expect(exchange.saves).toHaveLength(0)
})

test('стандарт для опоры восстанавливает выбранную функцию по Назад из группы', async () => {
    mockCalculationFulcrumRoute(true, [1, 3])
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=711')
    await screen.findByRole('button', {name: /№711/, current: true})
    const opora = await screen.findByRole('button', {name: 'Опора 3'})
    await waitFor(() => expect(opora).toBeEnabled())
    await user.click(opora)
    await screen.findByRole('button', {name: 'Опора 3', current: true})
    await waitFor(() => expect(router.state.location.search).not.toContain('function='))
    await act(() => router.navigate(-1))
    await waitFor(() => expect(router.state.location.search).toContain('function=711'))
    expect(await screen.findByRole('button', {name: /№711/, current: true})).toBeVisible()
})

test('открывает единственный доступный расчёт при неоднозначном основном маршруте', async () => {
    persisted = [std500Source(), {...std500Source(), id: 9}]
    const router = open('/routes?node=unit%3A12&purpose=diagnostic')
    await waitFor(() => expect(router.state.location.search).toContain('route=18'))
    expect(screen.getByRole('heading', {name: 'Расчётный маршрут'})).toBeVisible()
    expect(screen.queryByRole('combobox', {name: 'Маршрут агрегата'})).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('открывает единственный расчёт и после выбора другого основного измерительного маршрута', async () => {
    persisted = [std500Source(), {...std500Source(), id: 9}]
    localStorage.setItem('diez:measure-route:1:12', '9')
    const router = open('/routes?node=unit%3A12&purpose=diagnostic')
    await waitFor(() => expect(router.state.location.search).toContain('route=18'))
    expect(screen.getByRole('heading', {name: 'Расчётный маршрут'})).toBeVisible()
    expect(screen.queryByRole('combobox', {name: 'Маршрут агрегата'})).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('несколько одноимённых расчётных маршрутов можно различить и выбрать по номеру', async () => {
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    request.mockImplementation((command, parse, options) => {
        if (command.method !== apiMethods.getDiagnosticRoutes)
            return fallback(command, parse, options)
        return Promise.resolve(
            parse(
                [22, 23, 24].map((id) => ({
                    id,
                    uid: 12,
                    name: 'Маршрут расчета',
                    measureRouteId: 8,
                    routeContractVersion: 5,
                    ...(id === 24
                        ? {std510CalculationStandard: true}
                        : {std500CalculationStandard: true}),
                    items: [],
                })),
            ),
        )
    })
    const user = userEvent.setup()
    const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    await user.click(await screen.findByRole('combobox', {name: 'Маршрут агрегата'}))
    expect(screen.queryByRole('heading', {name: 'Расчётный маршрут'})).not.toBeInTheDocument()
    expect(screen.getByRole('option', {name: 'Маршрут расчета · СТД-500 · №22'})).toBeVisible()
    expect(screen.getByRole('option', {name: 'Маршрут расчета · СТД-510'})).toBeVisible()
    await user.click(screen.getByRole('option', {name: 'Маршрут расчета · СТД-500 · №23'}))
    await waitFor(() => expect(router.state.location.search).toContain('route=23'))
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        'Маршрут расчета · СТД-500 · №23',
    )
})

function mockCalculationReplacement(
    marker: (typeof calculationStandardMarkers)[number],
    outcome: 'success' | 'conflict' | 'busy' | 'unsupported',
    initialFulcrum = 1,
    legacy: 'withMetadata' | 'missingMetadata' | 'invalidMetadata' | false = false,
    switchToStd510 = false,
) {
    const target = {uid: 12, measureRouteId: 8, diagnosticRouteId: 22}
    const itemsRevision = 'A'.repeat(64)
    const expectedRevision = switchToStd510 ? 'C'.repeat(64) : itemsRevision
    const family = ['STD500', 'STD510', 'STD3300', 'FALCON'][
        calculationStandardMarkers.indexOf(marker)
    ]
    const method = apiMethods.replaceStandardCalculationRoute
    const request = vi.spyOn(diezApi, 'request')
    const fallback = request.getMockImplementation()!
    const diagnosisConfig = {
        standard: {
            deviceType: 'AudioCard',
            inputKind: 'Spectrum',
            mode: 'Ordinary',
            upperFreq: 1000,
            frequencyBand: 'High',
            filterFreq: 0,
            size: 1600,
            avgCount: 1,
            units: 'Accel',
            fulcrumNo: 1,
            direction: 'Vert',
        },
    }
    let replaced = false
    request.mockImplementation((command, parse, options) => {
        if (command.method === apiMethods.getCapabilities)
            return Promise.resolve(
                parse({
                    methods: {
                        [method]: outcome !== 'unsupported',
                        [apiMethods.previewCalculationStandardFunction]: initialFulcrum !== 1,
                        [apiMethods.saveCalculationStandardFunction]: initialFulcrum !== 1,
                    },
                }),
            )
        if (command.method === apiMethods.getDiagnosticRoutes)
            return Promise.resolve(
                parse([
                    {
                        id: target.diagnosticRouteId,
                        ...target,
                        name: legacy ? 'расчетны' : 'Стандарт',
                        routeContractVersion: 5,
                        ...(legacy && !replaced
                            ? legacy === 'missingMetadata'
                                ? {}
                                : {
                                      legacyCalculationReplacement: {
                                          family,
                                          revision:
                                              legacy === 'invalidMetadata'
                                                  ? 'invalid'
                                                  : expectedRevision.toLowerCase(),
                                      },
                                  }
                            : {
                                  [switchToStd510 && replaced
                                      ? 'std510CalculationStandard'
                                      : marker]: true,
                                  standardCalculationRevision: replaced
                                      ? 'B'.repeat(64)
                                      : itemsRevision,
                                  ...(switchToStd510 && !replaced
                                      ? {standardCalculationReplacementRevision: expectedRevision}
                                      : {}),
                              }),
                        items: [
                            {
                                id: replaced ? 801 : 701,
                                diagnosisConfig: {
                                    standard: {
                                        ...diagnosisConfig.standard,
                                        fulcrumNo: replaced ? 1 : initialFulcrum,
                                    },
                                },
                            },
                        ],
                    },
                ]),
            )
        if (command.method === method) {
            replaced = true
            if (outcome === 'conflict')
                return Promise.reject(Error('STD500_CALCULATION_ROUTE_CHANGED'))
            if (outcome === 'busy') return Promise.reject(Error('STD500_CALCULATION_ROUTE_BUSY'))
            return Promise.resolve(
                parse({
                    ...target,
                    replaced,
                    ...(switchToStd510 ? {replacementFamily: 'STD510'} : {}),
                }),
            )
        }
        return fallback(command, parse, options)
    })
    return {
        expectedRequest: {...target, expectedRevision},
        replacements: () => request.mock.calls.filter(([command]) => command.method === method),
        reads: () =>
            request.mock.calls.filter(
                ([command]) => command.method === apiMethods.getDiagnosticRoutes,
            ),
    }
}

test.each(
    calculationStandardMarkers.flatMap((marker) => [
        {marker, old: false},
        {marker, old: true},
    ]),
)(
    'замена состава $marker, старый формат $old, подтверждается и перечитывает расчёт',
    async ({marker, old}) => {
        const exchange = mockCalculationReplacement(marker, 'success', 1, old && 'withMetadata')
        const user = userEvent.setup()
        const router = open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
        await screen.findByRole('button', {name: /№701/, current: true})
        expect(screen.getByRole('heading', {name: 'Расчётный маршрут'})).toBeVisible()
        expect(screen.queryByRole('combobox', {name: 'Маршрут агрегата'})).not.toBeInTheDocument()
        expect(screen.queryByText('расчетны')).not.toBeInTheDocument()
        const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
        await waitFor(() => expect(standard).toBeEnabled())

        await user.click(standard)
        const confirmation = () =>
            within(
                screen.getByRole('dialog', {
                    name: 'Заменить расчётный маршрут стандартным?',
                }),
            )
        await user.click(confirmation().getByRole('button', {name: 'Нет'}))
        expect(exchange.replacements()).toHaveLength(0)
        expect(screen.getByRole('button', {name: /№701/, current: true})).toBeVisible()

        await user.click(standard)
        await user.click(confirmation().getByRole('button', {name: 'Да'}))
        expect(await screen.findByRole('button', {name: /№801/})).toBeVisible()
        expect(screen.queryByRole('button', {name: /№701/})).not.toBeInTheDocument()
        await waitFor(() => expect(router.state.location.search).not.toContain('function='))
        expect(exchange.replacements()).toHaveLength(1)
        expect(exchange.replacements()[0]?.[0].data).toEqual(exchange.expectedRequest)
        expect(exchange.reads().at(-1)?.[0].data).toEqual({
            uid: 12,
            routeContractVersion: 5,
            ids: [22],
        })
    },
)

test('заменяет расчёт после смены прибора по отдельной ревизии подтверждения', async () => {
    const exchange = mockCalculationReplacement(
        'std500CalculationStandard',
        'success',
        1,
        false,
        true,
    )
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
    await screen.findByRole('button', {name: /№701/, current: true})
    const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(standard).toBeEnabled())

    await user.click(standard)
    const confirmation = screen.getByRole('dialog', {
        name: 'Заменить расчётный маршрут стандартным?',
    })
    expect(exchange.replacements()).toHaveLength(0)
    await user.click(within(confirmation).getByRole('button', {name: 'Да'}))

    await waitFor(() => expect(exchange.replacements()).toHaveLength(1))
    expect(exchange.replacements()[0]?.[0].data).toEqual(exchange.expectedRequest)
    expect(await screen.findByRole('button', {name: /№801/})).toBeVisible()
})

test('замена расчётного стандарта закрывает добавление в исчезнувшем направлении', async () => {
    mockCalculationReplacement('std500CalculationStandard', 'success', 77)
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22')
    await user.click(await screen.findByRole('button', {name: 'Вертикальное'}))
    expect(
        await screen.findByRole('form', {name: 'Введите параметры для добавляемой функции'}),
    ).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    const confirm = await screen.findByRole('dialog', {
        name: 'Заменить расчётный маршрут стандартным?',
    })
    await user.click(within(confirm).getByRole('button', {name: 'Да'}))
    expect(await screen.findByRole('button', {name: 'Опора 1'})).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Опора 77'})).not.toBeInTheDocument()
    expect(
        screen.queryByRole('form', {name: 'Введите параметры для добавляемой функции'}),
    ).not.toBeInTheDocument()
})

test.each(['missingMetadata', 'invalidMetadata'] as const)(
    'старый расчёт без подтверждённых метаданных %s нельзя заменить',
    async (legacy) => {
        const exchange = mockCalculationReplacement(
            'std500CalculationStandard',
            'success',
            1,
            legacy,
        )
        const user = userEvent.setup()
        open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
        const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
        expect(standard).toBeDisabled()
        await user.click(standard)
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(exchange.replacements()).toHaveLength(0)
    },
)

test('подтверждение замены сбрасывается, если сервер обновил ревизию старого расчёта', async () => {
    const exchange = mockCalculationReplacement(
        'std500CalculationStandard',
        'success',
        1,
        'withMetadata',
    )
    const user = userEvent.setup()
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
    const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(standard).toBeEnabled())
    await user.click(standard)
    expect(
        screen.getByRole('dialog', {name: 'Заменить расчётный маршрут стандартным?'}),
    ).toBeVisible()
    await act(async () => {
        queryClient.setQueryData<MeasureRoute[]>(queryKeys.routesEditor.list(12, true), (routes) =>
            routes?.map((row) => ({
                ...row,
                raw: {
                    ...row.raw,
                    legacyCalculationReplacement: {family: 'STD500', revision: 'C'.repeat(64)},
                },
            })),
        )
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(exchange.replacements()).toHaveLength(0)
})

test('обновление возможностей API не сбрасывает текущий черновик СТД-500', async () => {
    mockCalculationReplacement('std500CalculationStandard', 'success')
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
    const size = () => screen.getByRole('spinbutton', {name: /Длина реализации/})
    await screen.findByRole('spinbutton', {name: /Длина реализации/})
    await waitFor(() => expect(size()).toBeEnabled())
    fireEvent.change(size(), {target: {value: '3200'}})
    expect(size()).toHaveValue(3200)
    const capabilities = queryKeys.routesEditor.calculationCapabilities('STD500')
    await act(async () => {
        queryClient.setQueryData<{edit: boolean}>(capabilities, (current) => ({
            ...current,
            edit: true,
        }))
        await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(size()).toHaveValue(3200)
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
})

test('замена расчётного стандарта недоступна на прежнем API', async () => {
    const exchange = mockCalculationReplacement('std500CalculationStandard', 'unsupported')
    open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
    const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() =>
        expect(
            queryClient.getQueryState(queryKeys.routesEditor.calculationCapabilities('STD500'))
                ?.status,
        ).toBe('success'),
    )
    expect(standard).toBeDisabled()
    expect(exchange.replacements()).toHaveLength(0)
})

test.each([
    [
        'conflict',
        'Состав расчётного маршрута изменился. Проверьте обновлённый маршрут перед заменой.',
    ],
    ['busy', 'Расчётный маршрут занят другой операцией. Повторите попытку.'],
] as const)(
    'замена расчётного стандарта защищает черновик и перечитывает конфликт %s без повторной записи',
    async (outcome, message) => {
        const exchange = mockCalculationReplacement('std500CalculationStandard', outcome)
        const reportError = vi.spyOn(toast, 'error')
        const user = userEvent.setup()
        open('/routes?node=unit%3A12&purpose=diagnostic&route=22&function=701')
        const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
        await waitFor(() => expect(standard).toBeEnabled())
        const remove = screen.getByRole('button', {name: 'Удалить функцию'})
        await user.click(remove)
        expect(standard).toBeDisabled()
        await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
        await waitFor(() => expect(standard).toBeEnabled())

        await user.click(standard)
        const confirmation = within(
            screen.getByRole('dialog', {name: 'Заменить расчётный маршрут стандартным?'}),
        )
        await user.click(confirmation.getByRole('button', {name: 'Да'}))
        expect(await screen.findByRole('button', {name: /№801/})).toBeVisible()
        expect(exchange.replacements()).toHaveLength(1)
        expect(reportError).toHaveBeenCalledWith(message)
    },
)

async function openEtalonSource(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', {name: 'Загрузить маршрут из эталона'}))
    await user.click(await screen.findByRole('button', {name: 'Эталон'}))
    await user.type(await screen.findByRole('combobox', {name: 'Поиск эталона'}), '31')
    await user.click(await screen.findByRole('option', {name: 'Эталон насоса (31)'}))
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут'}))
}

test('загрузка из эталона меняет выбранный вид после подтверждения и проверяет чтением', async () => {
    const current = {...std500Source(), routeTypeId: 18}
    const unselected = {...std500Source(), id: 44}
    persisted = [current, unselected]
    etalonRetainFirst = true
    const before = structuredClone(unselected)
    const user = userEvent.setup()
    open()

    await openEtalonSource(user)
    const replace = await screen.findByRole('button', {name: 'Заменить маршрут'})
    expect(screen.getByRole('list', {name: 'Функции из эталона'})).toBeVisible()
    expect(screen.getByText(/^Назначение — /)).toBeVisible()
    expect(etalonWrites).toHaveLength(0)
    await user.click(replace)

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(etalonWrites).toEqual([
        {
            etalonId: 31,
            expectedRevision: 4,
            targetUid: 12,
            targetRouteId: 8,
            expectedPreviewSha256: 'a'.repeat(64),
        },
    ])
    expect(persisted.find(({id}) => id === 8)?.routeTypeId).toBe(18)
    expect(persisted.find(({id}) => id === 44)).toEqual(before)
})

test('пустой вид эталона оставляет выбранный маршрут без записи', async () => {
    persisted = [std500Source()]
    etalonFailure = 'empty'
    const report = vi.spyOn(toast, 'error')
    const user = userEvent.setup()
    open()

    await openEtalonSource(user)
    await waitFor(() =>
        expect(report).toHaveBeenCalledWith('В эталоне нет функций выбранного вида маршрута.'),
    )
    expect(etalonWrites).toHaveLength(0)
    expect(screen.queryByRole('button', {name: 'Заменить маршрут'})).not.toBeInTheDocument()
})

test('загрузка опоры вне диапазона требует согласия и подтверждается после потери ответа без повтора', async () => {
    persisted = [std500Source()]
    etalonOutside = [7]
    etalonFailure = 'timeout'
    const user = userEvent.setup()
    open()

    await openEtalonSource(user)
    const replace = await screen.findByRole('button', {name: 'Заменить маршрут'})
    expect(replace).toBeDisabled()
    await user.click(screen.getByRole('checkbox', {name: /опор 7/i}))
    await user.click(replace)

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(etalonWrites).toEqual([expect.objectContaining({confirmOutOfRange: true})])
    expect(persisted[0]?.items[0]?.id).toBe(401)
})

test('после неоднозначной записи эталона проверка не посылает вторую замену', async () => {
    persisted = [std500Source()]
    etalonFailure = 'read-fails'
    const user = userEvent.setup()
    open()

    await openEtalonSource(user)
    await user.click(await screen.findByRole('button', {name: 'Заменить маршрут'}))

    const verify = await screen.findByRole('button', {name: 'Проверить сохранение'})
    expect(etalonWrites).toHaveLength(1)
    readsFail = false
    await user.click(verify)

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(etalonWrites).toHaveLength(1)
})

test('проверка пропавшего запроса из эталона принимает фактический состав редактора', async () => {
    persisted = [std500Source()]
    const original = structuredClone(persisted)
    etalonFailure = 'dropped'
    const report = vi.spyOn(toast, 'error')
    const user = userEvent.setup()
    open()

    await openEtalonSource(user)
    await user.click(await screen.findByRole('button', {name: 'Заменить маршрут'}))
    await user.click(await screen.findByRole('button', {name: 'Проверить сохранение'}))
    expect(report).toHaveBeenCalledWith('В базе другой состав. Замена маршрута не подтверждена.')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(etalonWrites).toHaveLength(1)
    expect(persisted).toEqual(original)
})

test('при отказе API из-за устаревшего эталона нужна новая подготовка', async () => {
    persisted = [std500Source()]
    etalonFailure = 'stale'
    const user = userEvent.setup()
    open()

    await openEtalonSource(user)
    await user.click(await screen.findByRole('button', {name: 'Заменить маршрут'}))

    expect(await screen.findByRole('button', {name: 'Загрузить маршрут'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Заменить маршрут'})).not.toBeInTheDocument()
    expect(etalonWrites).toHaveLength(1)
    expect(persisted[0]?.items[0]?.id).not.toBe(401)
})

test('после записи из эталона проверка допускает смену области редактора в той же сессии', async () => {
    persisted = [std500Source()]
    const [base] = parseRoutes(persisted, 12)
    let canWrite = true
    afterEtalonWrite = () => {
        canWrite = false
    }
    const plan = await etalonRouteRepository.preview(
        base!,
        {etalonId: 31, revision: 4, name: 'Эталон насоса', archived: false, parentCategoryId: null},
        () => canWrite,
    )

    const saved = await etalonRouteRepository.apply(
        plan,
        false,
        () => canWrite,
        () => true,
    )

    expect(saved.items[0]?.id).toBe(401)
    expect(etalonWrites).toHaveLength(1)
})
