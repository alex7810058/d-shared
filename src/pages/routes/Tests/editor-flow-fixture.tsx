import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useLayoutEffect, type ReactNode} from 'react'
import {createMemoryRouter, RouterProvider, type RouteObject} from 'react-router'
import {toast} from 'sonner'
import {afterEach, beforeEach, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {useActiveAnalyzer} from '@/features/active-analyzer'
import {apiIfaces, apiMethods, diezApi, queryClient} from '@/shared/api'
import {paths} from '@/shared/config/routes'

import type {EditorMutation} from '../model/editor-mutation'
import {wireRoute} from './fixtures'
import {unitWithNumbers} from './fulcrum-fixture'
import {serverPreviewResponse} from './server-preview-fixture'

vi.mock('@/features/equipment-tree/api/equipment-dto-parser', async (importOriginal) => ({
    ...(await importOriginal()),
    parseUnitList: (data: unknown) => data,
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
            {
                id: 'placement:2',
                sourceId: '2',
                name: 'Цех',
                parentId: 'placement:1',
                kind: 'placement',
                order: 0,
            },
        ],
        getUnits: async () => [
            {
                id: 'unit:12',
                sourceId: '12',
                name: 'Насос',
                parentId: 'placement:2',
                kind: 'unit',
                order: 0,
            },
        ],
    },
}))

export type WireEditorRoute = ReturnType<typeof serverPreviewResponse>['measureRoute'] & {
    id: number
    uid: number
    name: string
    routeTypeId: number
    targetDeviceTypeCode?: number | null
}
type Handler = (
    route: WireEditorRoute,
    mutation: EditorMutation,
) => Promise<WireEditorRoute> | WireEditorRoute
const original = {...wireRoute, ...serverPreviewResponse(wireRoute, [1]).measureRoute}
export const savedEditorRoute = {
    ...original,
    items: original.items.map((item, i) => ({...item, id: 81 + i})),
}
export let mutationHandler: Handler
export const requests: {method: string; data?: unknown}[] = []
let router: ReturnType<typeof createMemoryRouter>
let storedRoutes: WireEditorRoute[]
let saveHandler: (route: WireEditorRoute) => unknown
let exactWorkingBaseHandler: ((method: string, data: unknown) => unknown) | undefined

/** Подменяет ответы новой операции загрузки рабочей базы. */
export function respondToExactWorkingBase(handler: typeof exactWorkingBaseHandler) {
    exactWorkingBaseHandler = handler
}

let hiddenAnalyzerType: number | undefined

/** Убирает тип анализатора из следующих серверных чтений каталога. */
export function hideAnalyzerType(deviceTypeCode: number) {
    hiddenAnalyzerType = deviceTypeCode
}

/** Задаёт сохранённые определения для сценария первого сохранения. */
export function setStoredRoutes(rows: WireEditorRoute[]) {
    storedRoutes = structuredClone(rows)
}

/** Подменяет результат записи для проверки задержек и неопределённого результата. */
export function respondToSave(handler: typeof saveHandler) {
    saveHandler = handler
}

/** Эмулирует серверную запись с распределением ID по возрастанию временных ID. */
export function persistEditorRoute(route: WireEditorRoute) {
    const id = route.id < 0 ? 99 : route.id
    const itemIdMap = Object.fromEntries(
        route.items
            .filter((item) => item.id < 0)
            .sort((a, b) => a.id - b.id)
            .map((item, i) => [item.id, 201 + i]),
    )
    const saved = {
        ...route,
        id,
        routeContractVersion: 5,
        items: route.items.map((item) => ({...item, id: itemIdMap[item.id] ?? item.id})),
    }
    storedRoutes = [...storedRoutes.filter((row) => row.id !== id), saved]
    return {
        isSuccess: true,
        measureRoutesSaved: 1,
        measureRouteItemsSaved: route.items.length,
        itemIdMap,
        routeIdMap: route.id < 0 ? {[route.id]: id} : null,
        routeContractVersion: 1,
        deviceWritePerformed: false,
        saveIsUpload: false,
    }
}

/** Подставляет ответ чистой мутации; список сохранённых маршрутов остаётся неизменным. */
export function respondWith(handler: Handler) {
    mutationHandler = handler
}

beforeEach(() => {
    localStorage.removeItem('diez:measure-route:1:12')
    localStorage.removeItem('diez.workspace.1.analyzer')
    queryClient.clear()
    requests.length = 0
    mutationHandler = (route) => route
    storedRoutes = [structuredClone(savedEditorRoute)]
    hiddenAnalyzerType = undefined
    saveHandler = persistEditorRoute
    exactWorkingBaseHandler = undefined
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        requests.push(request)
        if (request.method === apiMethods.getDevices) {
            if ((request.data as {scope?: string} | undefined)?.scope === 'types')
                return parse(
                    [
                        {
                            deviceTypeCode: 21,
                            deviceType: 'STD500',
                            displayName: 'STD-500',
                            runtimeModelId: 10,
                        },
                        {
                            deviceTypeCode: 18,
                            deviceType: 'STD3300',
                            displayName: 'STD-3300',
                            runtimeModelId: 11,
                        },
                    ].filter(({deviceTypeCode}) => deviceTypeCode !== hiddenAnalyzerType),
                )
            return parse([
                {
                    id: 7,
                    name: 'СТД-500 стенда',
                    model_id: 10,
                    physical_model: 'STD500',
                    device_type: 'STD500',
                },
            ])
        }
        if (request.method === apiMethods.getList && request.iface === apiIfaces.deviceModel)
            return parse([{id: 10, name: 'STD500'}])
        if (request.method === apiMethods.getList && request.iface === 'unit')
            return parse([
                {...unitWithNumbers(12, [1]), unitid: '1234', name: 'Насос', placement_id: 2},
            ])
        if (request.method === apiMethods.getList)
            return parse(
                request.iface === 'catalog'
                    ? [{id: 9, type: 'route'}]
                    : [
                          {id: 17, name: 'Основной', catalog_id: 9},
                          {id: 18, name: 'Специальный', catalog_id: 9},
                          {id: 19, name: 'СКЗ', catalog_id: 9},
                      ],
            )
        if (request.method === apiMethods.getUnits) return parse([{id: 12, channels: []}])
        if (request.method === apiMethods.getMeasureRoutes) {
            const ids = (request.data as {ids?: number[]} | undefined)?.ids
            return parse(
                structuredClone(
                    Array.isArray(ids)
                        ? storedRoutes.filter(({id}) => ids.includes(id))
                        : storedRoutes,
                ),
            )
        }
        if (request.method === apiMethods.previewDeleteMeasureRoute) {
            const {uid, measureRouteId} = request.data as {uid: number; measureRouteId: number}
            const target = storedRoutes.find(
                ({id, uid: owner}) => id === measureRouteId && owner === uid,
            )!
            return parse({
                success: true,
                stage: 'route48-full-measure-route-delete-v1',
                phase: 'preview',
                readOnly: true,
                uid,
                measureRouteId,
                routeName: target.name,
                routeTypeId: target.routeTypeId,
                targetDeviceTypeCode: target.targetDeviceTypeCode ?? null,
                itemCount: target.items.length,
                itemIds: target.items.map(({id}) => id),
                bindingCount: 0,
                diagnosisRouteReferences: [],
                diagnosisRouteItemReferences: [],
                canDelete: true,
                sourceSemanticSha256: 'D'.repeat(64),
                databaseWriteCommandsSent: [],
                deviceCommandsSent: [],
                deviceIoStarted: false,
            })
        }
        if (request.method === apiMethods.applyDeleteMeasureRoute) {
            const {uid, measureRouteId} = request.data as {uid: number; measureRouteId: number}
            const target = storedRoutes.find(
                ({id, uid: owner}) => id === measureRouteId && owner === uid,
            )!
            storedRoutes = storedRoutes.filter((row) => row !== target)
            return parse({
                success: true,
                stage: 'route48-full-measure-route-delete-v1',
                phase: 'apply-readback',
                uid,
                measureRouteId,
                deletedRouteId: measureRouteId,
                routeDeleted: true,
                measureRoutesDeleted: 1,
                measureRouteItemsDeleted: target.items.length,
                measureRouteDeviceBindingsDeleted: 0,
                sourceSemanticSha256: 'D'.repeat(64),
                apiWriteReturned: true,
                exactReadback: true,
                databaseWriteCommandsSent: ['deleteMeasureRoute'],
                deviceCommandsSent: [],
                deviceIoStarted: false,
                automaticRetryAllowed: false,
                automaticResendAllowed: false,
            })
        }
        if (request.method === apiMethods.std500RouteSaveRequest)
            return parse(
                await saveHandler(
                    (request.data as unknown as {measureRoute: WireEditorRoute}).measureRoute,
                ),
            )
        if (
            exactWorkingBaseHandler &&
            (request.method === apiMethods.previewStd500WorkingBaseRoute ||
                request.method === apiMethods.applyStd500WorkingBaseRoute)
        )
            return parse(await exactWorkingBaseHandler(request.method, request.data))
        if (request.method === apiMethods.getStd500FrontendCapabilities)
            return parse({
                frontendApiContractVersion: 1,
                routeContractVersion: 5,
                saveUploadsToDevice: false,
                serverAssignedAggregateIdentitySupported: true,
                routeSaveSupported: true,
                routeEditorMutationSupported: true,
                methods: {
                    routeSave: apiMethods.std500RouteSaveRequest,
                    routeEditorMutation: apiMethods.std500RouteEditorMutationRequest,
                },
                editorCapabilities: {
                    workingBaseExactCopySupported: exactWorkingBaseHandler !== undefined,
                    routeKinds: [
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
            const data = request.data as unknown as {
                measureRoute: WireEditorRoute
                mutation: EditorMutation
            }
            const result =
                String(data.mutation.action) === 'replace-standard-route'
                    ? {
                          ...data.measureRoute,
                          ...serverPreviewResponse(data.measureRoute, [1]).measureRoute,
                      }
                    : await mutationHandler(data.measureRoute, data.mutation)
            return parse({
                ...serverPreviewResponse(wireRoute),
                measureRoute: result,
                routeSemanticSha256: 'A'.repeat(64),
                cleared: result.items.length === 0,
                warnings: ['Проверено сервером'],
                ...(data.mutation.action === 'paste-fulcrum' ||
                data.mutation.action === 'paste-direction'
                    ? {
                          pasteSummary: {
                              scope:
                                  data.mutation.action === 'paste-fulcrum'
                                      ? 'fulcrum'
                                      : 'direction',
                              collisionAction: data.mutation.collisionAction ?? 'append',
                              targetExistingItemCount: 0,
                              removedItemCount: 0,
                              appendedItemCount: data.mutation.clipboardItems?.length ?? 0,
                              duplicateSlotCount: 0,
                              saveBlockedByDuplicates: false,
                          },
                      }
                    : {}),
            })
        }
        throw new Error('Неожиданный запрос: ' + request.method)
    })
})

afterEach(() => {
    toast.dismiss()
    router?.dispose()
    queryClient.clear()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

/** Открывает основное определение СТД-500 и ждёт разрешения серверного редактора. */
export async function openStd500(
    initialEntry = '/routes?node=unit%3A12&route=8&function=81',
    waitForReady = true,
    analyzer?: NonNullable<ReturnType<typeof useActiveAnalyzer>[0]>,
) {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    function seedRoute(route: RouteObject): RouteObject {
        if (route.children) return {...route, children: route.children.map(seedRoute)}
        if (!analyzer || route.path !== paths.measurementRoutes) return route
        return {...route, element: <AnalyzerSeed analyzer={analyzer}>{route.element}</AnalyzerSeed>}
    }
    router = createMemoryRouter(routes.map(seedRoute), {
        initialEntries: [initialEntry],
    })
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
    if (!waitForReady) return router
    await screen.findByRole('button', {name: 'Добавить маршрут опоры'})
    await waitFor(() => {
        if (screen.getByRole('button', {name: 'Добавить маршрут опоры'}).hasAttribute('disabled'))
            throw new Error('Ожидание возможностей редактора')
    })
    return router
}

/** Выбирает функцию и ждёт автоматически открытой формы параметров. */
export async function editStd500(id = 81) {
    await userEvent.click(screen.getByRole('button', {name: new RegExp('· №' + id + '$')}))
    await screen.findByRole('form', {name: 'Параметры функции СТД-500'})
}

function AnalyzerSeed({
    analyzer,
    children,
}: {
    analyzer?: NonNullable<ReturnType<typeof useActiveAnalyzer>[0]>
    children: ReactNode
}) {
    const [, select] = useActiveAnalyzer()
    useLayoutEffect(() => {
        if (analyzer) select(analyzer)
    }, [analyzer, select])
    return children
}

/** Открывает пустой вид маршрута СТД-500 и запускает ручное добавление опоры. */
export async function openStd500ManualCreation() {
    const router = await openStd500('/routes?node=unit%3A12', false, {
        id: '7',
        name: 'СТД-500 стенда',
        model: 'STD500',
        modelId: 10,
        family: 'STD500',
        deviceType: 'STD500',
    })
    const manual = await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000})
    await waitFor(() => expectEnabled(manual))
    if (
        screen.queryByRole('heading', {name: 'Новый измерительный маршрут'}) ||
        screen.queryByRole('button', {name: 'Новый маршрут'})
    )
        throw new Error('Пустой маршрут должен открываться внутри рабочего пространства')
    await userEvent.click(manual)
    const add = await screen.findByRole('button', {name: 'Добавить маршрут опоры'}, {timeout: 5000})
    await waitFor(() => expectEnabled(add))
    return router
}

function expectEnabled(button: HTMLElement) {
    if (button.hasAttribute('disabled')) throw new Error('Ожидание готовности ручного создания')
}
