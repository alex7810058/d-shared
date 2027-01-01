import {act, cleanup, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useLayoutEffect, type ReactNode} from 'react'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {useActiveAnalyzer} from '@/features/active-analyzer'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    type diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

import type {JsonObject} from '../../../model/types'
import {unitWithNumbers} from '../../../Tests/fulcrum-fixture'
import type {RouteFunctionMutation} from '../api/route-function-editor-repository'

const unit = {id: 'unit:12', sourceId: '12', name: 'Насос', parentId: null, kind: 'unit', order: 0}
const requestApi = vi.hoisted(() =>
    vi.fn<typeof diezApi.request>(async ({method}) => {
        throw new Error('Сценарий не настроил ответ API: ' + method)
    }),
)
vi.mock('@/shared/api/diez/diez-api', async (importOriginal) => {
    const original = await importOriginal<typeof import('@/shared/api/diez/diez-api')>()
    return {...original, diezApi: {...original.diezApi, request: requestApi}}
})
vi.mock('@/shared/api/unit-list', () => ({
    getUnitList: async () => [
        {id: 12, unitid: 'НС1', name: 'Насос'},
        {id: 13, unitid: 'К1', name: 'Компрессор'},
    ],
}))
vi.mock('@/features/equipment-tree/api/equipment-repository', () => ({
    equipmentRepository: {getPlacements: async () => [], getUnits: async () => [unit]},
}))

let setActiveAnalyzer: ReturnType<typeof useActiveAnalyzer>[1]

function AnalyzerSelectionProbe() {
    const [, setAnalyzer] = useActiveAnalyzer()
    useLayoutEffect(() => {
        setActiveAnalyzer = setAnalyzer
    }, [setAnalyzer])
    return null
}

vi.mock('@/features/active-analyzer', async (original) => {
    const actual = await original<typeof import('@/features/active-analyzer')>()
    return {
        ...actual,
        ActiveAnalyzerProvider: ({children}: {children: ReactNode}) => (
            <actual.ActiveAnalyzerProvider>
                <AnalyzerSelectionProbe />
                {children}
            </actual.ActiveAnalyzerProvider>
        ),
    }
})

const analyzers = [
    {deviceTypeCode: 16, deviceType: 'FALCON', displayName: 'Falcon', runtimeModelId: 11},
    {deviceTypeCode: 22, deviceType: 'STD510', displayName: 'СТД-510', runtimeModelId: null},
] as const
const std3300 = {deviceTypeCode: 18, deviceType: 'STD3300', displayName: 'СТД-3300'}
const types = [
    {id: 17, name: 'Основной', catalog_id: 3},
    {id: 18, name: 'Специальный', catalog_id: 3},
    {id: 19, name: 'СКЗ', catalog_id: 3},
] as const
const ready = {timeout: 5000}
const session = {user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'}
let router: ReturnType<typeof createMemoryRouter>

afterEach(() => {
    cleanup()
    router?.dispose()
    queryClient.clear()
    useSessionStore.getState().clearSession()
    localStorage.removeItem('diez:measure-route:1:12')
    requestApi.mockReset()
})

type Request = {iface: string; method: string; data?: unknown}
type Header = {
    id: number
    uid: number
    routeTypeId: number
    targetDeviceTypeCode: number
    name: string
    deviceSnapshot: null
}
type FunctionCall = {
    uid: number
    measureRouteId: number
    targetDeviceTypeCode: number
    mutation: RouteFunctionMutation
    expectedSourceSemanticSha256?: string
    expectedPlanSemanticSha256?: string
}

function mockServer(fulcrums: number[]) {
    let saved: (Header & {items: JsonObject[]}) | null = null
    let nextItemId = 91
    let nextPlan = 1
    let currentSha = {sourceSemanticSha256: '', planSemanticSha256: ''}
    let standardPlan: JsonObject[] = []
    const requests: Request[] = []
    const scenario = {
        createOutcome: 'success' as 'success' | 'reject' | 'timeout',
        addOutcome: 'success' as 'success' | 'reject' | 'timeout',
        withholdReadback: false,
        waitForCreationSources: Promise.resolve(),
        waitForPreview: Promise.resolve(),
        waitForApply: Promise.resolve(),
        collision: false,
        workingBaseOutcome: 'success' as
            | 'success'
            | 'empty'
            | 'stale'
            | 'rollback'
            | 'timeout'
            | 'dropped',
        outsideFulcrums: [] as number[],
        historicalTarget: false,
    }

    requestApi.mockImplementation(async (request, parse) => {
        requests.push(request)
        const {method, iface, data} = request
        if (method === apiMethods.getDevices)
            return parse(
                (data as {scope: string}).scope === 'types'
                    ? [...analyzers, {...std3300, runtimeModelId: 18}]
                    : [],
            )
        if (method === apiMethods.getList) {
            if (iface === apiIfaces.unit) {
                await scenario.waitForCreationSources
                return parse([{...unitWithNumbers(12, fulcrums), name: 'Насос', unitid: 'НС1'}])
            }
            if (iface === apiIfaces.catalog) return parse([{id: 3, type: 'route'}])
            if (iface === apiIfaces.catalogItem) return parse(types)
            if (iface === apiIfaces.deviceModel) return parse([{id: 11, name: 'Falcon'}])
        }
        if (method === apiMethods.getUnits) return parse([{id: 12, channels: []}])
        if (method === apiMethods.getMeasureRoutes) {
            if (scenario.withholdReadback) throw new Error('Чтение временно недоступно')
            return parse(
                saved
                    ? [
                          {
                              ...structuredClone(saved),
                              ...(scenario.historicalTarget ? {targetDeviceTypeCode: null} : {}),
                              ...(iface === apiIfaces.diaes ? {routeContractVersion: 5} : {}),
                          },
                      ]
                    : [],
            )
        }
        if (
            method === apiMethods.previewManualWorkingBaseRoute ||
            method === apiMethods.applyManualWorkingBaseRoute
        ) {
            if (!saved) throw new Error('В рабочую базу загружается сохранённый маршрут')
            const preview = method === apiMethods.previewManualWorkingBaseRoute
            if (preview) await scenario.waitForPreview
            if (preview && scenario.workingBaseOutcome === 'empty')
                throw new ApiResponseError('MANUAL_WORKING_BASE_EMPTY_SOURCE')
            if (!preview && scenario.workingBaseOutcome === 'stale')
                throw new ApiResponseError('MANUAL_WORKING_BASE_STALE')
            if (!preview && scenario.workingBaseOutcome === 'dropped') throw new Error('TIMEOUT')
            if (!preview && scenario.workingBaseOutcome === 'rollback')
                throw new ApiResponseError('MANUAL_WORKING_BASE_WRITE_FAILED')
            const wrapper =
                saved.routeTypeId === 17 ? 'standard' : saved.routeTypeId === 18 ? 'special' : 'rms'
            const expectedItems = [0, 1].map((sortOrder) => ({
                tagAddr: null,
                enabled: true,
                sortOrder,
                measurementConfig: {
                    [wrapper]: {
                        deviceType: 'STD3300',
                        legacyDeviceTypeField: 18,
                        displayName: 'Импортированная функция',
                        fulcrumNo: scenario.outsideFulcrums[0] ?? 3,
                        direction: 'Vert',
                        inputKind: 'Scalar',
                        mode: 'Rms',
                        units: 'Speed',
                        warnLimit: 4.5,
                    },
                },
            }))
            const receipt = {
                contractVersion: 1,
                sourceUid: 13,
                sourceRouteId: 14,
                targetUid: 12,
                targetRouteId: 8,
                routeTypeId: saved.routeTypeId,
                targetDeviceTypeCode: saved.targetDeviceTypeCode,
                sourceItemCount: expectedItems.length,
                targetItemCount: saved.items.length,
                previewSha256: 'a'.repeat(64),
                outOfRangeFulcrums: scenario.outsideFulcrums,
                expectedItems,
                readOnly: preview,
                databaseWritePerformed: !preview,
            }
            if (!preview) {
                saved = {...saved, items: expectedItems.map((row) => ({...row, id: nextItemId++}))}
                scenario.historicalTarget = false
                if (scenario.workingBaseOutcome === 'timeout') {
                    scenario.withholdReadback = true
                    throw new Error('TIMEOUT')
                }
            }
            return parse(receipt)
        }
        if (method === apiMethods.saveEmptyMeasureRouteHeader) {
            if (scenario.createOutcome === 'reject')
                throw new ApiResponseError('ROUTE48_G1_UNSUPPORTED_DEVICE_TYPE')
            const {measureRoute} = data as {measureRoute: Header}
            saved = {...measureRoute, id: 8, deviceSnapshot: null, items: []}
            if (scenario.createOutcome === 'timeout') {
                scenario.withholdReadback = true
                throw new Error('TIMEOUT')
            }
            return parse({
                routeContractVersion: 5,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: 0,
                saveIsUpload: false,
                targetDeviceTypeCode: saved.targetDeviceTypeCode,
                persistedMeasureRouteId: saved.id,
                routeIdMap: {'-1': saved.id},
            })
        }
        if (
            method === apiMethods.previewMeasureRouteFunctionEdit ||
            method === apiMethods.applyMeasureRouteFunctionEdit
        ) {
            if (!saved) throw new Error('Функцию можно изменять только в сохранённом маршруте')
            const preview = method === apiMethods.previewMeasureRouteFunctionEdit
            const {mutation} = data as FunctionCall
            const adding = mutation.action === 'add'
            const deleting = mutation.action === 'delete'
            const pasting =
                mutation.action === 'paste-fulcrum' || mutation.action === 'paste-direction'
            const inTarget = (row: JsonObject) => {
                if (!pasting) return false
                const {standard} = row.measurementConfig as {standard: JsonObject}
                return (
                    standard.fulcrumNo === mutation.fulcrumNo &&
                    (mutation.action === 'paste-fulcrum' ||
                        standard.direction === mutation.direction)
                )
            }
            const occupied = pasting && saved.items.some(inTarget)
            if (preview && adding && scenario.collision && !mutation.collisionAction)
                throw new ApiResponseError('ROUTE48_G3C2_COLLISION_DECISION_REQUIRED')
            if (preview && pasting && occupied && !mutation.collisionAction)
                throw new ApiResponseError('ROUTE48_G3C2_COLLISION_DECISION_REQUIRED')
            const replaced =
                pasting && mutation.collisionAction === 'replace'
                    ? saved.items.filter(inTarget)
                    : []
            let items = saved.items.filter((row) => !replaced.includes(row))
            if (adding) items = [...items, {...mutation.item, sortOrder: items.length}]
            if (deleting) items = items.filter(({id}) => id !== mutation.itemId)
            if (mutation.action === 'edit')
                items = items.map((row) => (row.id === mutation.itemId ? mutation.item : row))
            if (pasting) {
                const firstOrder =
                    Math.max(-1, ...saved.items.map((row) => Number(row.sortOrder))) + 1
                items = [
                    ...items,
                    ...mutation.clipboardItems.map((row, index) => {
                        const {standard} = row.measurementConfig as {standard: JsonObject}
                        return {
                            ...row,
                            id: -1 - index,
                            sortOrder: firstOrder + index,
                            measurementConfig: {
                                standard: {
                                    ...standard,
                                    fulcrumNo: mutation.fulcrumNo,
                                    direction:
                                        mutation.action === 'paste-direction'
                                            ? mutation.direction
                                            : standard.direction!,
                                },
                            },
                        }
                    }),
                ]
            }
            const planned = {...saved, items}
            if (preview) {
                await scenario.waitForPreview
                currentSha = {
                    sourceSemanticSha256: String(nextPlan).padStart(64, 'A'),
                    planSemanticSha256: String(nextPlan).padStart(64, 'B'),
                }
                nextPlan += 1
            }
            const response = {
                ...currentSha,
                success: true,
                uid: 12,
                measureRouteId: saved.id,
                targetDeviceTypeCode: saved.targetDeviceTypeCode,
                action: mutation.action,
                routeRemovalOnEmpty: false,
                routeEmptyAfterDelete: items.length === 0 && !adding,
                deviceIoStarted: false,
                changedItemId: mutation.action === 'edit' ? mutation.itemId : null,
                addedTemporaryItemId: adding ? -1 : null,
                removedItemIds: deleting ? [mutation.itemId] : replaced.map(({id}) => id),
            }
            if (preview)
                return parse({
                    ...response,
                    stage: 'route48-g3c2-function-editor',
                    readOnly: true,
                    plannedMeasureRoute: planned,
                })
            await scenario.waitForApply
            if (adding && scenario.addOutcome === 'reject')
                throw new ApiResponseError('ROUTE48_G3C2_DB_UNAVAILABLE')

            const itemIdMap = Object.fromEntries(
                items.flatMap(({id}) =>
                    typeof id === 'number' && id < 0 ? [[id, nextItemId++]] : [],
                ),
            )
            const persistedItemId = adding ? itemIdMap['-1'] : null
            saved = {
                ...planned,
                items: items.map((row) =>
                    typeof row.id === 'number' && row.id < 0
                        ? {...row, id: itemIdMap[row.id]!}
                        : row,
                ),
            }
            if ((adding || pasting) && scenario.addOutcome === 'timeout') {
                scenario.withholdReadback = true
                throw new Error('TIMEOUT')
            }
            return parse({
                ...response,
                stage: 'route48-g3c2-function-edit',
                phase: 'apply-readback',
                exactReadback: true,
                apiWriteReturned: true,
                persistedItemId,
                writeResult: adding || pasting ? {itemIdMap} : {routeDeleted: false},
            })
        }
        if (
            method === apiMethods.previewStd510StandardRoute ||
            method === apiMethods.previewFalconStandardRoute
        ) {
            if (!saved) throw new Error('Маршрут не открыт')
            const {standardGroup, routeKind} = data as {
                standardGroup: {fulcrumNo: number; direction?: string}
                routeKind: string
            }
            const template = saved.items[0]!
            const {standard} = template.measurementConfig as {standard: JsonObject}
            const directions = standardGroup.direction
                ? [standardGroup.direction]
                : ['Vert', 'Horz', 'Axial']
            standardPlan = [
                ...saved.items,
                ...directions.map((direction, index) => ({
                    ...template,
                    id: -1 - index,
                    tagAddr: 'Штатная ' + direction,
                    sortOrder: saved!.items.length + index,
                    measurementConfig: {standard: {...standard, ...standardGroup, direction}},
                })),
            ]
            return parse({
                uid: 12,
                measureRouteId: saved.id,
                routeKind,
                standardGroup,
                readOnly: true,
                sourceSemanticSha256: 'A'.repeat(64),
                planSemanticSha256: 'B'.repeat(64),
                plannedMeasureRoute: {...saved, items: standardPlan},
                items: standardPlan,
            })
        }
        if (
            method === apiMethods.applyStd510StandardRoute ||
            method === apiMethods.applyFalconStandardRoute
        ) {
            if (!saved) throw new Error('Маршрут не открыт')
            saved = {
                ...saved,
                items: standardPlan.map((row) =>
                    Number(row.id) < 0 ? {...row, id: nextItemId++} : row,
                ),
            }
            return parse({success: true, exactReadback: true, measureRouteId: saved.id})
        }
        throw new Error('Неожиданный запрос: ' + method)
    })
    return {
        requests,
        scenario,
        saved: () => saved,
        calls: (method: string) => requests.filter((request) => request.method === method),
    }
}

async function open(
    analyzer: (typeof analyzers)[number]['displayName'],
    typeId: number = 17,
    fulcrums = [1, 3],
) {
    const server = mockServer(fulcrums)
    useSessionStore.getState().setSession(session)
    router = createMemoryRouter(routes, {initialEntries: ['/data-import?node=unit%3A12']})
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
    const user = userEvent.setup()
    const analyzerSelector = await screen.findByRole('combobox', {name: 'Анализатор'}, ready)
    await waitFor(() => expect(analyzerSelector).toHaveTextContent('Выберите анализатор'), ready)
    await user.click(analyzerSelector)
    await user.click(await screen.findByRole('option', {name: analyzer}, ready))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    if (typeId !== 17) {
        const type = types.find(({id}) => id === typeId)!
        await user.click(await screen.findByRole('combobox', {name: 'Маршрут агрегата'}, ready))
        await user.click(screen.getByRole('option', {name: new RegExp(type.name)}))
    }
    return {...server, user}
}
type Flow = Awaited<ReturnType<typeof open>>

async function selectWorkingBaseSource(user: Flow['user']) {
    const load = await screen.findByRole(
        'button',
        {name: 'Загрузить маршрут из рабочей базы'},
        ready,
    )
    await waitFor(() => expect(load).toBeEnabled(), ready)
    await user.click(load)
    const dialog = within(
        await screen.findByRole('dialog', {name: 'Загрузить маршрут из рабочей базы'}),
    )
    const aggregate = dialog.getByRole('button', {name: 'Агрегат источника'})
    await waitFor(() => expect(aggregate).toBeEnabled(), ready)
    await user.click(aggregate)
    await user.click(await screen.findByRole('option', {name: /Компрессор/}, ready))
    return dialog
}

async function previewWorkingBase(user: Flow['user']) {
    const dialog = await selectWorkingBaseSource(user)
    await user.click(dialog.getByRole('button', {name: 'Загрузить маршрут'}))
    return within(await screen.findByRole('dialog', {name: 'Подтвердите замену маршрута'}, ready))
}

test('загрузка из рабочей базы выбирает только агрегат для открытого вида', async () => {
    const {user, calls} = await open('Falcon', 18)
    await requestCreation(user)
    await saveFunction(user)
    const dialog = await selectWorkingBaseSource(user)
    expect(dialog.getByText('Маршрут «Специальный»')).toBeVisible()
    expect(dialog.getByRole('button', {name: 'Агрегат источника'})).toHaveTextContent('Компрессор')
    expect(dialog.queryByRole('combobox')).not.toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByRole('dialog', {name: 'Загрузить маршрут из рабочей базы'})).toBeNull()
    expect(calls(apiMethods.previewManualWorkingBaseRoute)).toHaveLength(0)
}, 15000)

test.each(
    analyzers.flatMap(({displayName}) =>
        types.map(({id, name}) => ({displayName, typeId: id, typeName: name})),
    ),
)(
    'загрузка из рабочей базы переносит один вид $typeName для $displayName с исходными параметрами',
    async ({displayName, typeId, typeName}) => {
        const {user, calls, requests, saved} = await open(displayName, typeId)
        await requestCreation(user)
        await saveFunction(user)
        const toolbar = within(
            screen.getByRole('toolbar', {name: `Действия с функциями ${displayName}`}),
        )
        const workingBase = toolbar.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'})
        const etalon = toolbar.getByRole('button', {name: 'Загрузить маршрут из эталона'})
        expect(workingBase.parentElement?.nextElementSibling).toBe(etalon.parentElement)
        const confirmation = await previewWorkingBase(user)
        expect(
            confirmation.getByText(new RegExp(`Маршрут «${typeName}».*Компрессор`)),
        ).toBeVisible()
        expect(calls(apiMethods.previewManualWorkingBaseRoute)[0]?.data).toEqual({
            sourceUid: 13,
            targetUid: 12,
            targetRouteId: 8,
        })
        expect(calls(apiMethods.applyManualWorkingBaseRoute)).toHaveLength(0)
        await user.click(confirmation.getByRole('button', {name: 'Заменить маршрут'}))
        expect(
            await screen.findByText('Маршрут загружен из рабочей базы.', {}, ready),
        ).toBeVisible()
        expect(calls(apiMethods.applyManualWorkingBaseRoute)[0]?.data).toEqual({
            sourceUid: 13,
            sourceRouteId: 14,
            targetUid: 12,
            targetRouteId: 8,
            expectedPreviewSha256: 'a'.repeat(64),
            confirmOutOfRange: false,
        })
        readbackAfter(requests, apiMethods.applyManualWorkingBaseRoute, apiIfaces.diaes)
        expect(saved()?.items).toHaveLength(2)
        expect(
            screen.queryByRole('dialog', {name: 'Маршрут создан для другого прибора'}),
        ).toBeNull()
        const navigation = within(screen.getByRole('navigation', {name: 'Функции маршрута'}))
        const revealDirection = navigation.queryByRole('button', {name: 'Раскрыть Вертикальное'})
        if (revealDirection) await user.click(revealDirection)
        const [functionButton] = await navigation.findAllByRole(
            'button',
            {name: /Импортированная функция/},
            ready,
        )
        await user.click(functionButton!)
        const details = screen.getByRole('form', {name: 'Параметры функции'})
        expect(within(details).getByDisplayValue('Rms')).toBeDisabled()
        expect(within(details).getByLabelText('Нижняя уставка')).toHaveValue(4.5)
    },
    17000,
)

test('загрузка из рабочей базы отдельно предупреждает об опоре вне диапазона и сохраняет состав после отказа', async () => {
    const {user, calls, scenario, saved} = await open('СТД-510')
    await requestCreation(user)
    await saveFunction(user)
    const original = structuredClone(saved())
    scenario.outsideFulcrums = [5]
    const confirmation = await previewWorkingBase(user)
    await user.click(confirmation.getByRole('button', {name: 'Отмена'}))
    expect(calls(apiMethods.applyManualWorkingBaseRoute)).toHaveLength(0)
    const anotherConfirmation = await previewWorkingBase(user)
    await user.click(anotherConfirmation.getByRole('button', {name: 'Заменить маршрут'}))
    const warning = () =>
        within(screen.getByRole('dialog', {name: 'В маршруте есть опоры вне диапазона'}))
    expect(warning().getByText(/Опоры 5/)).toBeVisible()
    expect(calls(apiMethods.applyManualWorkingBaseRoute)).toHaveLength(0)
    await user.click(warning().getByRole('button', {name: 'Отмена'}))
    expect(calls(apiMethods.applyManualWorkingBaseRoute)).toHaveLength(0)
    expect(saved()).toEqual(original)
    const confirmed = await previewWorkingBase(user)
    await user.click(confirmed.getByRole('button', {name: 'Заменить маршрут'}))
    await user.click(warning().getByRole('button', {name: 'Загрузить с отсутствующими опорами'}))
    expect(await screen.findByText('Маршрут загружен из рабочей базы.', {}, ready)).toBeVisible()
    expect(calls(apiMethods.applyManualWorkingBaseRoute)[0]?.data).toMatchObject({
        confirmOutOfRange: true,
    })
}, 17000)

test.each([
    ['empty', /нет функций открытого вида/, 0],
    ['stale', /Маршрут источника или назначения изменился/, 1],
    ['rollback', /Сервер отклонил замену/, 1],
] as const)(
    'загрузка из рабочей базы при отказе %s оставляет состав и не требует проверки записи',
    async (outcome, message, writes) => {
        const {user, calls, scenario, saved} = await open('Falcon', 19)
        await requestCreation(user)
        await saveFunction(user)
        const initial = structuredClone(saved())
        scenario.workingBaseOutcome = outcome
        if (outcome === 'empty') {
            const select = await selectWorkingBaseSource(user)
            await user.click(select.getByRole('button', {name: 'Загрузить маршрут'}))
        } else {
            const confirmation = await previewWorkingBase(user)
            await user.click(confirmation.getByRole('button', {name: 'Заменить маршрут'}))
        }
        expect(await screen.findByText(message, {}, ready)).toBeVisible()
        expect(calls(apiMethods.applyManualWorkingBaseRoute)).toHaveLength(writes)
        expect(saved()).toEqual(initial)
        expect(screen.queryByRole('button', {name: 'Проверить сохранение'})).toBeNull()
    },
    17000,
)

test('загрузка из рабочей базы проверяет потерянный ответ чтением для старого заголовка без кода', async () => {
    const {user, calls, scenario} = await open('СТД-510')
    await requestCreation(user)
    await saveFunction(user)
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
        ready,
    )
    scenario.historicalTarget = true
    await act(async () => {
        await queryClient.invalidateQueries({queryKey: queryKeys.routesEditor.list(12, false)})
    })
    scenario.workingBaseOutcome = 'timeout'
    const confirmation = await previewWorkingBase(user)
    await user.click(confirmation.getByRole('button', {name: 'Заменить маршрут'}))
    const verify = await screen.findByRole('button', {name: 'Проверить сохранение'}, ready)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'})).toBeDisabled()
    expect(calls(apiMethods.applyManualWorkingBaseRoute)).toHaveLength(1)
    scenario.withholdReadback = false
    await user.click(verify)
    expect(await screen.findByText('Маршрут загружен из рабочей базы.', {}, ready)).toBeVisible()
    expect(calls(apiMethods.applyManualWorkingBaseRoute)).toHaveLength(1)
    expect(screen.queryByRole('button', {name: 'Проверить сохранение'})).toBeNull()
}, 17000)

test('после потери запроса на замену свежий исходный состав разблокирует редактор', async () => {
    const {user, calls, scenario, saved} = await open('Falcon')
    await requestCreation(user)
    await saveFunction(user)
    const original = structuredClone(saved())
    scenario.workingBaseOutcome = 'dropped'
    const confirmation = await previewWorkingBase(user)
    await user.click(confirmation.getByRole('button', {name: 'Заменить маршрут'}))
    await user.click(await screen.findByRole('button', {name: 'Проверить сохранение'}, ready))
    expect(
        await screen.findByText(
            'В базе другой состав. Замена маршрута не подтверждена.',
            {},
            ready,
        ),
    ).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Проверить сохранение'})).toBeNull()
    expect(screen.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'})).toBeEnabled()
    expect(calls(apiMethods.applyManualWorkingBaseRoute)).toHaveLength(1)
    expect(saved()).toEqual(original)
}, 17000)

test('загрузка из рабочей базы аннулирует задержанный предпросмотр после смены анализатора', async () => {
    const {user, calls, scenario, saved} = await open('Falcon')
    await requestCreation(user)
    await saveFunction(user)
    const source = await selectWorkingBaseSource(user)
    const original = structuredClone(saved())
    let releasePreview = () => {}
    scenario.waitForPreview = new Promise<void>((resolve) => {
        releasePreview = resolve
    })
    await user.click(source.getByRole('button', {name: 'Загрузить маршрут'}))
    await waitFor(
        () => expect(calls(apiMethods.previewManualWorkingBaseRoute)).toHaveLength(1),
        ready,
    )
    await switchAnalyzer(analyzers[1])
    await switchAnalyzer(analyzers[0])
    await act(async () => releasePreview())
    expect(screen.queryByRole('dialog', {name: 'Подтвердите замену маршрута'})).toBeNull()
    expect(calls(apiMethods.applyManualWorkingBaseRoute)).toHaveLength(0)
    expect(saved()).toEqual(original)
}, 17000)

async function switchAnalyzer(analyzer: (typeof analyzers)[number] | typeof std3300) {
    const {deviceTypeCode, displayName, deviceType} = analyzer
    await act(async () => {
        setActiveAnalyzer({
            id: `type:${deviceTypeCode}`,
            name: displayName,
            model: displayName,
            deviceType,
            deviceTypeCode,
        })
    })
}

async function requestCreation(user: Flow['user']) {
    await waitFor(
        () => expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeEnabled(),
        ready,
    )
    await user.click(screen.getByRole('button', {name: 'Добавить функцию'}))
    expect(
        screen.queryByRole('dialog', {name: 'Создать пустой маршрут и добавить функцию'}),
    ).not.toBeInTheDocument()
}

async function saveFunction(user: Flow['user']) {
    const save = await waitFor(() => {
        const toolbar = screen.getByRole('toolbar', {name: 'Действия маршрута'})
        const adding = screen.queryByRole('form', {name: /^Добавить функцию /})
        const button = within(toolbar).getByRole('button', {
            name: adding ? 'Добавить' : 'Сохранить',
        })
        expect(button).toBeEnabled()
        return button
    }, ready)
    await user.click(save)
}

function readbackAfter(requests: Request[], action: string, iface: string) {
    const index = requests.findLastIndex((request) => request.method === action)
    expect(index).toBeGreaterThanOrEqual(0)
    expect(requests.slice(index + 1)).toContainEqual(
        expect.objectContaining({
            iface,
            method: apiMethods.getMeasureRoutes,
            data: expect.objectContaining(
                iface === apiIfaces.diaes
                    ? {uid: 12, routeContractVersion: 5}
                    : {uid: 12, ids: [8]},
            ),
        }),
    )
}

test.each(
    analyzers.flatMap(({displayName, deviceTypeCode}) =>
        types.map(({id, name}) => ({
            displayName,
            deviceTypeCode,
            routeTypeId: id,
            routeTypeName: name,
        })),
    ),
)(
    'ручное создание маршрута $displayName, $routeTypeName, добавляет и редактирует первую функцию',
    async ({displayName, deviceTypeCode, routeTypeId}) => {
        const {user, calls, requests, saved} = await open(displayName, routeTypeId)
        const g1 = apiMethods.saveEmptyMeasureRouteHeader
        const apply = apiMethods.applyMeasureRouteFunctionEdit
        expect(calls(g1)).toEqual([])
        expect(calls(apply)).toEqual([])
        await requestCreation(user)
        const form = within(
            await screen.findByRole('form', {name: `Добавить функцию ${displayName}`}, ready),
        )
        expect(calls(g1)).toEqual([
            {
                iface: apiIfaces.hub,
                method: g1,
                data: {
                    uid: 12,
                    measureRoute: {
                        id: -1,
                        uid: 12,
                        targetDeviceTypeCode: deviceTypeCode,
                        name: 'НС1 -Насос',
                        routeTypeId,
                        items: [],
                    },
                },
            },
        ])
        readbackAfter(requests, g1, apiIfaces.diaes)
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
        expect(saved()?.items).toEqual([])
        expect(!!form.queryByRole('combobox', {name: 'Тип измерения'})).toBe(deviceTypeCode === 16)
        expect(form.queryByRole('button', {name: /Предпросмотр|Сохранить|Отмена/})).toBeNull()
        await saveFunction(user)
        expect(
            screen.queryByRole('dialog', {name: 'Применить изменение функции?'}),
        ).not.toBeInTheDocument()
        await waitFor(
            () =>
                expect(new URLSearchParams(router.state.location.search).get('function')).toBe(
                    '91',
                ),
            ready,
        )
        const add = calls(apply)[0]!.data as FunctionCall
        expect(add).toMatchObject({
            uid: 12,
            measureRouteId: 8,
            targetDeviceTypeCode: deviceTypeCode,
            mutation: {
                action: 'add',
                item: {
                    id: -1,
                    deviceId: null,
                    devicePath: null,
                    measurementConfig: {
                        standard: {
                            inputKind: deviceTypeCode === 22 ? 'Signal' : 'Spectrum',
                            legacyDeviceTypeField: deviceTypeCode,
                            legacyModeField: 1,
                            legacyAggregateIdentity: 'НС1',
                        },
                    },
                },
            },
            expectedSourceSemanticSha256: '1'.padStart(64, 'A'),
            expectedPlanSemanticSha256: '1'.padStart(64, 'B'),
        })
        expect(Object.keys(add).sort()).toEqual([
            'expectedPlanSemanticSha256',
            'expectedSourceSemanticSha256',
            'measureRouteId',
            'mutation',
            'targetDeviceTypeCode',
            'uid',
        ])
        readbackAfter(requests, apply, apiIfaces.hub)
        readbackAfter(requests, apply, apiIfaces.diaes)
        const firstItem = saved()?.items[0]
        expect(firstItem?.id).toBe(91)
        await waitFor(
            () =>
                expect(new URLSearchParams(router.state.location.search).get('function')).toBe(
                    '91',
                ),
            ready,
        )
        const toolbar = await screen.findByRole('toolbar', {
            name: `Действия с функциями ${displayName}`,
        })
        const addInDirection = await within(toolbar).findByRole(
            'button',
            {name: 'Добавить функцию'},
            ready,
        )
        expect(addInDirection).toBeEnabled()
        expect(within(toolbar).getAllByRole('button', {name: 'Добавить функцию'})).toHaveLength(1)
        const addTrigger = addInDirection.closest<HTMLElement>('[data-slot="tooltip-trigger"]')!
        await user.hover(addTrigger)
        expect(await screen.findByRole('tooltip', {}, ready)).toHaveTextContent('Добавить функцию')
        await user.unhover(addTrigger)
        const tree = screen.getByRole('navigation', {name: 'Функции маршрута'})
        expect(toolbar.parentElement?.parentElement).toContainElement(tree)

        expect(
            screen.queryByRole('button', {name: 'Редактировать функцию'}),
        ).not.toBeInTheDocument()
        const falcon = deviceTypeCode === 16
        const modeName = falcon ? 'Режим измерения' : 'Режим снятия'
        const mode = screen.getByRole('combobox', {name: modeName})
        expect(mode).toBeEnabled()
        await user.click(mode)
        await user.click(await screen.findByRole('option', {name: 'Огибающая'}, ready))
        const upper = () => screen.getByRole('combobox', {name: 'Верхняя частота диапазона'})
        const lower = () =>
            screen.getByRole('combobox', {
                name: falcon ? 'Средняя частота 1/3 октавного фильтра' : 'Нижняя частота диапазона',
            })
        expect(upper()).toHaveTextContent(falcon ? '39,06 Гц' : '1,0 кГц')
        if (falcon) {
            await user.click(upper())
            await user.click(await screen.findByRole('option', {name: '19,53 Гц'}, ready))
        }
        expect(lower()).toHaveTextContent(falcon ? '4 кГц' : '0,0 Гц')
        expect(lower()).toHaveProperty('disabled', !falcon)
        await saveFunction(user)
        expect(
            screen.queryByRole('dialog', {name: 'Применить изменение функции?'}),
        ).not.toBeInTheDocument()
        await waitFor(
            () => expect(screen.getByRole('combobox', {name: modeName})).toBeEnabled(),
            ready,
        )
        expect(calls(apply)[1]!.data).toMatchObject({
            mutation: {
                action: 'edit',
                itemId: 91,
                item: {
                    id: 91,
                    tagAddr: firstItem?.tagAddr,
                    deviceId: null,
                    devicePath: null,
                    measurementConfig: {
                        standard: {
                            legacyModeField: 2,
                            mode: 'Rounded',
                            upperFreq: deviceTypeCode === 16 ? 19 : 1000,
                            filterFreq: deviceTypeCode === 16 ? 4 : 20,
                        },
                    },
                },
            },
            expectedSourceSemanticSha256: '2'.padStart(64, 'A'),
            expectedPlanSemanticSha256: '2'.padStart(64, 'B'),
        })
        readbackAfter(requests, apply, apiIfaces.hub)
        readbackAfter(requests, apply, apiIfaces.diaes)
        expect(upper()).toHaveTextContent(falcon ? '19,53 Гц' : '1,0 кГц')
        expect(lower()).toHaveTextContent(falcon ? '4 кГц' : '0,0 Гц')
        expect(lower()).toHaveProperty('disabled', !falcon)
        expect(calls(g1)).toHaveLength(1)
        expect(calls(apiMethods.std500RouteEditorMutationRequest)).toHaveLength(0)
        expect(calls(apiMethods.putMeasureRoute)).toHaveLength(0)
    },
    20000,
)

test('отмена в шапке закрывает форму Falcon без предпросмотра и записи функции', async () => {
    const {user, calls, saved} = await open('Falcon')
    await requestCreation(user)
    const form = await screen.findByRole('form', {name: 'Добавить функцию Falcon'}, ready)
    const toolbar = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    expect(toolbar.getByRole('button', {name: 'Добавить'})).toBeVisible()
    await user.click(toolbar.getByRole('button', {name: 'Отменить изменения'}))
    expect(form).not.toBeInTheDocument()
    expect(toolbar.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(saved()?.items).toEqual([])
    expect(calls(apiMethods.previewMeasureRouteFunctionEdit)).toEqual([])
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toEqual([])
}, 15000)

test('ошибка G1 оставляет пустую рабочую область и не открывает форму функции', async () => {
    const {user, calls, scenario, saved} = await open('Falcon')
    scenario.createOutcome = 'reject'
    await requestCreation(user)
    await waitFor(() => {
        expect(calls(apiMethods.saveEmptyMeasureRouteHeader)).toHaveLength(1)
        expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeEnabled()
    }, ready)
    expect(saved()).toBeNull()
    expect(calls(apiMethods.previewMeasureRouteFunctionEdit)).toHaveLength(0)
    expect(screen.queryByRole('form', {name: 'Добавить функцию Falcon'})).not.toBeInTheDocument()
}, 15000)

test('после тайм-аута G1 повторное чтение открывает сохранённый маршрут без дубликата', async () => {
    const {user, calls, requests, scenario} = await open('СТД-510')
    scenario.createOutcome = 'timeout'
    await requestCreation(user)
    const verify = await screen.findByRole('button', {name: 'Проверить результат создания'}, ready)
    expect(calls(apiMethods.saveEmptyMeasureRouteHeader)).toHaveLength(1)
    expect(screen.queryByRole('form', {name: 'Добавить функцию СТД-510'})).not.toBeInTheDocument()
    scenario.withholdReadback = false
    await user.click(verify)
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8'),
        ready,
    )
    expect(calls(apiMethods.saveEmptyMeasureRouteHeader)).toHaveLength(1)
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(0)
    readbackAfter(requests, apiMethods.saveEmptyMeasureRouteHeader, apiIfaces.diaes)
}, 15000)

test('отклонённый ADD оставляет сохранённый пустой заголовок и позволяет повторить ADD', async () => {
    const {user, calls, scenario, saved} = await open('Falcon')
    scenario.addOutcome = 'reject'
    await requestCreation(user)
    await saveFunction(user)
    await screen.findByText('Не удалось сохранить изменение. Попробуйте позже.', {}, ready)
    expect(saved()).toMatchObject({id: 8, items: []})
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    expect(new URLSearchParams(router.state.location.search).get('function')).toBeNull()
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(1)
    scenario.addOutcome = 'success'
    await saveFunction(user)
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
        ready,
    )
    expect(calls(apiMethods.saveEmptyMeasureRouteHeader)).toHaveLength(1)
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(2)
}, 15000)

test('тайм-аут ADD восстанавливается чтением и идёт к постоянному ID без второй записи', async () => {
    const {user, calls, requests, scenario} = await open('СТД-510')
    scenario.addOutcome = 'timeout'
    await requestCreation(user)
    await saveFunction(user)
    const verify = await screen.findByRole('button', {name: 'Проверить сохранение'}, ready)
    expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeDisabled()
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(1)
    expect(new URLSearchParams(router.state.location.search).get('function')).toBeNull()
    scenario.withholdReadback = false
    await user.click(verify)
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
        ready,
    )
    expect(calls(apiMethods.saveEmptyMeasureRouteHeader)).toHaveLength(1)
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(1)
    readbackAfter(requests, apiMethods.applyMeasureRouteFunctionEdit, apiIfaces.hub)
    readbackAfter(requests, apiMethods.applyMeasureRouteFunctionEdit, apiIfaces.diaes)
}, 15000)

test('коллизия требует выбрать действие и повторить предпросмотр с новым планом', async () => {
    const {user, calls, scenario} = await open('Falcon')
    await requestCreation(user)
    await saveFunction(user)
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
        ready,
    )

    scenario.collision = true
    await user.click(screen.getByRole('button', {name: 'Добавить функцию'}))
    await saveFunction(user)
    const collision = within(
        await screen.findByRole('dialog', {name: 'Такая функция уже есть'}, ready),
    )
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(1)
    await user.click(collision.getByRole('button', {name: 'Разрешить дубль'}))
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('function')).toBe('92'),
        ready,
    )
    const previews = calls(apiMethods.previewMeasureRouteFunctionEdit)
    const prior = previews[1]!.data as FunctionCall
    expect(prior.mutation).not.toHaveProperty('collisionAction')
    expect(previews[2]!.data).toMatchObject({
        mutation: {action: 'add', collisionAction: 'allow-duplicate'},
    })
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)[1]!.data).toMatchObject({
        mutation: {action: 'add', collisionAction: 'allow-duplicate'},
        expectedSourceSemanticSha256: '2'.padStart(64, 'A'),
        expectedPlanSemanticSha256: '2'.padStart(64, 'B'),
    })
}, 15000)

test('смена сессии во время PREVIEW не открывает устаревшее подтверждение ADD', async () => {
    const {user, calls, scenario, saved} = await open('Falcon')
    await requestCreation(user)
    let releasePreview!: () => void
    scenario.waitForPreview = new Promise<void>((resolve) => {
        releasePreview = resolve
    })
    await saveFunction(user)
    await waitFor(
        () => expect(calls(apiMethods.previewMeasureRouteFunctionEdit)).toHaveLength(1),
        ready,
    )
    await act(async () => {
        useSessionStore.getState().setSession({...session, token: 'another-session'})
        releasePreview()
    })
    expect(screen.queryByRole('button', {name: 'Применить изменение'})).not.toBeInTheDocument()
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(0)
    expect(saved()).toMatchObject({id: 8, items: []})
}, 15000)

test('смена анализатора аннулирует план ADD даже после возврата к исходному выбору', async () => {
    const {user, calls, scenario, saved} = await open('Falcon')
    await requestCreation(user)
    let releasePreview!: () => void
    scenario.waitForPreview = new Promise<void>((resolve) => {
        releasePreview = resolve
    })
    await saveFunction(user)
    await waitFor(
        () => expect(calls(apiMethods.previewMeasureRouteFunctionEdit)).toHaveLength(1),
        ready,
    )
    await switchAnalyzer(analyzers[1])
    await switchAnalyzer(analyzers[0])
    await act(async () => releasePreview())
    expect(screen.queryByRole('button', {name: 'Применить изменение'})).not.toBeInTheDocument()
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(0)
    expect(saved()).toMatchObject({id: 8, items: []})
    await waitFor(
        () => expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeEnabled(),
        ready,
    )
    await user.click(screen.getByRole('button', {name: 'Добавить функцию'}))
    await saveFunction(user)
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
        ready,
    )
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)[0]!.data).toMatchObject({
        expectedSourceSemanticSha256: '2'.padStart(64, 'A'),
        expectedPlanSemanticSha256: '2'.padStart(64, 'B'),
    })
}, 15000)

test('завершившийся APPLY предыдущей сессии не подменяет выделение новой сессии', async () => {
    const {user, calls, scenario, saved} = await open('СТД-510')
    await requestCreation(user)
    let releaseApply!: () => void
    scenario.waitForApply = new Promise<void>((resolve) => {
        releaseApply = resolve
    })
    await saveFunction(user)
    await waitFor(
        () => expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(1),
        ready,
    )
    expect(screen.queryByText('Результат записи ещё не подтверждён')).not.toBeInTheDocument()
    expect(await screen.findByText('Сохранение маршрута…')).toBeVisible()
    const readCount = calls(apiMethods.getMeasureRoutes).filter(
        ({iface}) => iface === apiIfaces.hub,
    ).length
    await act(async () => {
        useSessionStore.getState().setSession({...session, token: 'another-session'})
        releaseApply()
    })
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(1)
    expect(
        calls(apiMethods.getMeasureRoutes).filter(({iface}) => iface === apiIfaces.hub),
    ).toHaveLength(readCount)
    expect(saved()?.items[0]?.id).toBe(91)
    expect(new URLSearchParams(router.state.location.search).get('function')).toBeNull()
    expect(screen.queryByRole('button', {name: 'Применить изменение'})).not.toBeInTheDocument()
}, 15000)

test('удаление последней функции СТД-510 сохраняет пустой маршрут', async () => {
    const {user, calls, requests, saved} = await open('СТД-510')
    await requestCreation(user)
    await saveFunction(user)
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
        ready,
    )
    await user.click(screen.getByRole('button', {name: 'Удалить функцию'}))
    await waitFor(
        () => expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(2),
        ready,
    )
    expect(await screen.findByText('В маршруте пока нет функций.', {}, ready)).toBeVisible()
    expect(saved()?.items).toEqual([])
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)[1]!.data).toMatchObject({
        mutation: {action: 'delete', itemId: 91},
    })
    expect(calls(apiMethods.saveEmptyMeasureRouteHeader)).toHaveLength(1)
    readbackAfter(requests, apiMethods.applyMeasureRouteFunctionEdit, apiIfaces.hub)
}, 15000)

test.each(['Falcon', 'СТД-510'] as const)(
    'удаляет отдельную функцию %s без дополнительного подтверждения',
    async (family) => {
        const {user, calls, saved} = await open(family)
        await requestCreation(user)
        await saveFunction(user)
        await waitFor(() => expect(saved()?.items).toHaveLength(1), ready)
        await waitFor(
            () => expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeEnabled(),
            ready,
        )
        await user.click(screen.getByRole('button', {name: 'Добавить функцию'}))
        await saveFunction(user)
        await waitFor(() => expect(saved()?.items).toHaveLength(2), ready)
        await user.click(screen.getByRole('button', {name: 'Удалить функцию'}))
        await waitFor(() => expect(saved()?.items).toHaveLength(1), ready)
        await waitFor(
            () => expect(screen.getByRole('button', {name: 'Удалить функцию'})).toBeEnabled(),
            ready,
        )
        expect(screen.queryByRole('dialog', {name: 'Удалить функцию?'})).not.toBeInTheDocument()
        expect(calls(apiMethods.applyMeasureRouteFunctionEdit).at(-1)?.data).toMatchObject({
            mutation: {action: 'delete'},
        })
    },
    15000,
)

test.each(['Falcon', 'СТД-510'] as const)(
    'сохраняет ввод новой функции %s при переходе к другой функции',
    async (family) => {
        const {user, saved, calls} = await open(family)
        await requestCreation(user)
        await saveFunction(user)
        await waitFor(() => expect(saved()?.items).toHaveLength(1), ready)
        await waitFor(
            () => expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeEnabled(),
            ready,
        )
        await user.click(screen.getByRole('button', {name: 'Добавить функцию'}))
        await saveFunction(user)
        await waitFor(() => expect(saved()?.items).toHaveLength(2), ready)
        await waitFor(
            () => expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeEnabled(),
            ready,
        )
        await user.click(screen.getByRole('button', {name: 'Добавить функцию'}))
        const form = await screen.findByRole('form', {name: `Добавить функцию ${family}`}, ready)
        const name = within(form).getByRole('textbox', {name: 'Имя в маршруте'})
        await user.clear(name)
        await user.type(name, 'Черновик')
        await user.click(await screen.findByRole('button', {name: /№91/}))
        expect(
            screen.queryByRole('dialog', {name: 'Есть несохранённые изменения'}),
        ).not.toBeInTheDocument()
        expect(
            screen.queryByRole('form', {name: `Добавить функцию ${family}`}),
        ).not.toBeInTheDocument()
        await act(() => router.navigate('/data-import'))
        const warning = await screen.findByRole('dialog', {name: 'Есть несохранённые изменения'})
        await user.click(within(warning).getByRole('button', {name: 'Остаться'}))
        await user.click(await screen.findByRole('button', {name: /№92/}))
        expect(
            within(await screen.findByRole('form', {name: `Добавить функцию ${family}`})).getByRole(
                'textbox',
                {name: 'Имя в маршруте'},
            ),
        ).toHaveValue('Черновик')
        expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(2)
    },
    20000,
)

test('при отсутствии опор в конфигурации СТД-510 добавляет функцию по номеру', async () => {
    const {user, calls} = await open('СТД-510', 17, [])
    await requestCreation(user)
    const form = within(await screen.findByRole('form', {name: 'Добавить функцию СТД-510'}, ready))
    await user.click(form.getByRole('tab', {name: 'По номеру'}))
    const fulcrum = form.getByRole('spinbutton', {name: 'Номер опоры'})
    await user.clear(fulcrum)
    await user.type(fulcrum, '27')
    await saveFunction(user)
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
        ready,
    )
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)[0]!.data).toMatchObject({
        mutation: {action: 'add', item: {measurementConfig: {standard: {fulcrumNo: 27}}}},
    })
}, 15000)

test('запрос создания истекает при смене анализатора до завершения проверки источников', async () => {
    const {user, calls, scenario, saved} = await open('Falcon')
    let releaseSource!: () => void
    scenario.waitForCreationSources = new Promise<void>((resolve) => {
        releaseSource = resolve
    })
    const readCount = calls(apiMethods.getList).filter(({iface}) => iface === apiIfaces.unit).length
    await requestCreation(user)
    await waitFor(
        () =>
            expect(
                calls(apiMethods.getList).filter(({iface}) => iface === apiIfaces.unit),
            ).toHaveLength(readCount + 1),
        ready,
    )
    await switchAnalyzer(analyzers[1])
    await switchAnalyzer(analyzers[0])
    await act(async () => releaseSource())
    await waitFor(
        () => expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeEnabled(),
        ready,
    )
    expect(calls(apiMethods.saveEmptyMeasureRouteHeader)).toHaveLength(0)
    expect(saved()).toBeNull()
}, 15000)

test('смена анализатора во время APPLY сохраняет план для проверки без повторной записи', async () => {
    const {user, calls, scenario, saved} = await open('Falcon')
    await requestCreation(user)
    let releaseApply!: () => void
    scenario.waitForApply = new Promise<void>((resolve) => {
        releaseApply = resolve
    })
    await saveFunction(user)
    await waitFor(
        () => expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(1),
        ready,
    )
    await switchAnalyzer(analyzers[1])
    await switchAnalyzer(analyzers[0])
    await act(async () => releaseApply())
    const verify = await screen.findByRole('button', {name: 'Проверить сохранение'}, ready)
    expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeDisabled()
    expect(new URLSearchParams(router.state.location.search).get('function')).toBeNull()
    expect(saved()?.items[0]?.id).toBe(91)
    await user.click(verify)
    await waitFor(
        () => expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
        ready,
    )
    expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(1)
}, 15000)

test.each([
    {analyzer: analyzers[1], answer: 'Нет'},
    {analyzer: std3300, answer: 'Нет'},
])(
    'Falcon открывает и сохраняет свою функцию после ответа «$answer»',
    async ({analyzer, answer}) => {
        const {user, calls, saved} = await open('Falcon', 19)
        await requestCreation(user)
        const kind = () => screen.getByRole('combobox', {name: 'Тип измерения'})
        await user.click(await screen.findByRole('combobox', {name: 'Тип измерения'}, ready))
        await user.click(await screen.findByRole('option', {name: 'Скаляр'}, ready))
        await saveFunction(user)
        await waitFor(() => expect(kind()).toHaveTextContent(/^Скаляр$/), ready)
        const writes = calls(apiMethods.applyMeasureRouteFunctionEdit).length
        const previews = calls(apiMethods.previewMeasureRouteFunctionEdit).length

        await switchAnalyzer(analyzer)
        const mismatch = within(
            await screen.findByRole('dialog', {name: 'Маршрут создан для другого прибора'}, ready),
        )
        await user.click(mismatch.getByRole('button', {name: answer}))
        await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}, ready))
        const toolbar = screen.getByRole('toolbar', {name: 'Действия с функциями Falcon'})
        expect(toolbar.parentElement?.parentElement).toContainElement(
            screen.getByRole('navigation', {name: 'Функции маршрута'}),
        )
        expect(kind()).toBeEnabled()
        await user.click(kind())
        await user.click(await screen.findByRole('option', {name: 'Сигнал'}, ready))
        expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toBeDisabled()
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
        expect(screen.getByText('Есть несохранённые изменения')).toBeVisible()
        expect(calls(apiMethods.previewMeasureRouteFunctionEdit)).toHaveLength(previews)
        expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(writes)

        await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
        const guard = await screen.findByRole(
            'dialog',
            {name: 'Есть несохранённые изменения'},
            ready,
        )
        expect(screen.getAllByRole('dialog', {hidden: true})).toHaveLength(1)
        await user.click(within(guard).getByRole('button', {name: 'Остаться'}))
        expect(kind()).toHaveTextContent('Сигнал')

        await saveFunction(user)
        await waitFor(
            () => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled(),
            ready,
        )
        expect(calls(apiMethods.applyMeasureRouteFunctionEdit)).toHaveLength(writes + 1)
        expect(saved()).toMatchObject({
            targetDeviceTypeCode: 16,
            items: [
                {
                    measurementConfig: {
                        standard: {inputKind: 'Signal', mode: 'Ordinary', size: 4096},
                    },
                },
            ],
        })
        expect(screen.getByText(`Выбранный прибор — ${analyzer.displayName}`)).toBeVisible()
        expect(calls(apiMethods.previewMeasureRouteDeviceConversion)).toHaveLength(0)
    },
    15000,
)

test.each([
    {
        family: 'СТД-510' as const,
        typeId: 17,
        routeKind: 'MAIN',
        apply: apiMethods.applyStd510StandardRoute,
    },
    {
        family: 'Falcon' as const,
        typeId: 18,
        routeKind: 'SPECIAL',
        apply: apiMethods.applyFalconStandardRoute,
    },
])(
    'добавляет штатную опору и направление в редакторе $family',
    async ({family, typeId, routeKind, apply}) => {
        const {user, saved, calls} = await open(family, typeId)
        await requestCreation(user)
        await saveFunction(user)
        await waitFor(() => expect(saved()?.items).toHaveLength(1), ready)
        const original = structuredClone(saved()!.items[0])
        const toolbar = () =>
            within(screen.getByRole('toolbar', {name: 'Действия с функциями ' + family}))
        const nav = () => within(screen.getByRole('navigation', {name: 'Функции маршрута'}))
        await user.click(nav().getByRole('button', {name: saved()!.name}))
        await user.click(toolbar().getByRole('button', {name: 'Добавить маршрут опоры'}))
        const findFulcrum = async () =>
            within(await screen.findByRole('dialog', {name: 'Добавить маршрут опоры'}, ready))
        const fulcrum = await findFulcrum()
        await user.click(fulcrum.getByRole('button', {name: 'Отмена'}))
        await waitFor(() => expect(document.body.style.pointerEvents).not.toBe('none'), ready)
        expect(calls(apply)).toHaveLength(0)
        await user.click(toolbar().getByRole('button', {name: 'Добавить маршрут опоры'}))
        const reopened = await findFulcrum()
        await user.type(reopened.getByRole('spinbutton', {name: 'Номер опоры'}), '3')
        await user.click(reopened.getByRole('button', {name: 'Добавить'}))
        await screen.findByRole('navigation', {name: 'Функции маршрута'}, ready)
        expect(await nav().findByRole('button', {name: 'Опора 3'}, ready)).toBeVisible()
        expect(saved()?.items[0]).toEqual(original)
        expect(screen.queryByRole('dialog', {name: 'Есть несохранённые изменения'})).toBeNull()
        await waitFor(() => expect(document.body.style.pointerEvents).not.toBe('none'), ready)
        await user.click(nav().getByRole('button', {name: 'Опора 1'}))
        expect(toolbar().getByRole('button', {name: 'Добавить маршрут направления'})).toBeEnabled()
        await user.click(screen.getByRole('button', {name: 'Добавить направление'}))
        const direction = within(
            await screen.findByRole('dialog', {name: 'Добавить маршрут направления'}, ready),
        )
        await user.click(direction.getByRole('combobox', {name: 'Направление'}))
        await user.click(screen.getByRole('option', {name: 'Осевое'}))
        await user.click(direction.getByRole('button', {name: 'Добавить'}))
        await waitFor(() => expect(saved()?.items).toHaveLength(5), ready)
        expect(saved()?.items[0]).toEqual(original)
        expect(calls(apply).map(({data}) => data)).toEqual([
            expect.objectContaining({routeKind, standardGroup: {fulcrumNo: 3}, confirmAdd: true}),
            expect.objectContaining({
                routeKind,
                standardGroup: {fulcrumNo: 1, direction: 'Axial'},
                confirmAdd: true,
            }),
        ])
        expect(
            calls(apply).every(({data}) => !Object.hasOwn(data as object, 'confirmReplace')),
        ).toBe(true)
    },
    25000,
)

test.each(analyzers)(
    '$displayName сохраняет обе скопированные группы и повторно вставляет снимок',
    async ({displayName}) => {
        const {user, saved, calls, requests, scenario} = await open(displayName)
        const apply = apiMethods.applyMeasureRouteFunctionEdit
        await requestCreation(user)
        await saveFunction(user)
        await screen.findByRole(
            'combobox',
            {
                name: displayName === 'Falcon' ? 'Режим измерения' : 'Режим снятия',
            },
            ready,
        )
        await waitFor(() => expect(saved()?.items).toHaveLength(1), ready)

        const nav = () => within(screen.getByRole('navigation', {name: 'Функции маршрута'}))
        const toolbar = () =>
            within(screen.getByRole('toolbar', {name: 'Действия с функциями ' + displayName}))
        const choosePoint = async (point: number) =>
            user.click(await nav().findByRole('button', {name: 'Опора ' + point}, ready))

        await choosePoint(1)
        await user.click(toolbar().getByRole('button', {name: 'Добавить маршрут направления'}))
        const add = within(
            await screen.findByRole('dialog', {name: 'Добавить маршрут направления'}, ready),
        )
        await user.click(add.getByRole('combobox', {name: 'Направление'}))
        await user.click(screen.getByRole('option', {name: 'Осевое'}))
        await user.click(add.getByRole('button', {name: 'Добавить'}))
        await nav().findByRole('button', {name: 'Осевое'}, ready)
        const original = structuredClone(saved()!.items)
        expect(original).toHaveLength(2)

        await choosePoint(1)
        await user.click(toolbar().getByRole('button', {name: 'Копировать маршрут опоры'}))
        const direction = await nav().findByRole('button', {name: 'Осевое'}, ready)
        await user.click(direction)
        await user.click(toolbar().getByRole('button', {name: 'Копировать маршрут направления'}))
        await user.pointer({
            target: nav().getByRole('button', {name: saved()!.name}),
            keys: '[MouseRight]',
        })
        const root = within(await screen.findByRole('menu', {}, ready))
        expect(root.getByRole('menuitem', {name: 'Вставить маршрут направления'})).toBeEnabled()
        await user.click(root.getByRole('menuitem', {name: 'Вставить маршрут опоры'}))
        const target = within(
            await screen.findByRole('dialog', {name: 'Выберите цель вставки'}, ready),
        )
        const number = target.getByRole('spinbutton', {name: 'Номер опоры'})
        await user.clear(number)
        await user.type(number, '3')
        await user.click(target.getByRole('button', {name: 'Вставить'}))
        await nav().findByRole('button', {name: 'Опора 3'}, ready)
        expect(saved()?.items.slice(0, 2)).toEqual(original)
        expect(saved()?.items.slice(2)).toMatchObject([
            {measurementConfig: {standard: {fulcrumNo: 3}}},
            {measurementConfig: {standard: {fulcrumNo: 3, direction: 'Axial'}}},
        ])
        expect(calls(apply)[1]?.data).toMatchObject({
            mutation: {action: 'paste-fulcrum', fulcrumNo: 3, clipboardItems: original},
        })
        readbackAfter(requests, apply, apiIfaces.hub)
        readbackAfter(requests, apply, apiIfaces.diaes)

        await choosePoint(3)
        await user.click(toolbar().getByRole('button', {name: 'Вставить маршрут опоры'}))
        const collision = () =>
            screen.findByRole('dialog', {name: 'В группе уже есть функции'}, ready)
        await user.click(within(await collision()).getByRole('button', {name: 'Отмена'}))
        expect(calls(apply)).toHaveLength(2)
        await waitFor(() => expect(document.body.style.pointerEvents).not.toBe('none'), ready)
        let allowApply = () => {}
        scenario.waitForApply = new Promise<void>((resolve) => {
            allowApply = resolve
        })
        const position = router.state.location.key
        await user.click(toolbar().getByRole('button', {name: 'Вставить маршрут опоры'}))
        await user.click(
            within(await collision()).getByRole('button', {name: 'Добавить к существующим'}),
        )
        await waitFor(() => expect(calls(apply)).toHaveLength(3), ready)
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
        expect(toolbar().getByRole('button', {name: 'Добавить функцию'})).toBeDisabled()
        await act(async () => allowApply())
        await waitFor(() => expect(saved()?.items).toHaveLength(6), ready)
        expect(calls(apply)[2]?.data).toMatchObject({
            mutation: {
                action: 'paste-fulcrum',
                fulcrumNo: 3,
                clipboardItems: original,
                collisionAction: 'allow-duplicate',
            },
        })
        await waitFor(
            () =>
                expect(
                    toolbar().getByRole('button', {name: 'Вставить маршрут опоры'}),
                ).toBeEnabled(),
            ready,
        )
        expect(nav().getByRole('button', {name: 'Опора 3'})).toHaveAttribute('aria-current', 'true')
        expect(router.state.location.key).toBe(position)
        expect(screen.queryByRole('dialog', {name: 'Есть несохранённые изменения'})).toBeNull()
        await user.click(toolbar().getByRole('button', {name: 'Вставить маршрут опоры'}))
        await user.click(within(await collision()).getByRole('button', {name: 'Заменить группу'}))
        await waitFor(() => expect(saved()?.items).toHaveLength(4), ready)
        expect(calls(apply)[3]?.data).toMatchObject({
            mutation: {
                action: 'paste-fulcrum',
                fulcrumNo: 3,
                clipboardItems: original,
                collisionAction: 'replace',
            },
        })
        await waitFor(
            () =>
                expect(
                    toolbar().getByRole('button', {name: 'Вставить маршрут опоры'}),
                ).toBeEnabled(),
            ready,
        )
        await user.pointer({
            target: nav().getByRole('button', {name: saved()!.name}),
            keys: '[MouseRight]',
        })
        await user.click(
            within(await screen.findByRole('menu', {}, ready)).getByRole('menuitem', {
                name: 'Вставить маршрут направления',
            }),
        )
        const directionTarget = within(
            await screen.findByRole('dialog', {name: 'Выберите цель вставки'}, ready),
        )
        await user.click(directionTarget.getByRole('combobox', {name: 'Направление'}))
        await user.click(screen.getByRole('option', {name: 'Вертикальное'}))
        scenario.addOutcome = 'timeout'
        await user.click(directionTarget.getByRole('button', {name: 'Вставить'}))
        const verify = await screen.findByRole('button', {name: 'Проверить сохранение'}, ready)
        expect(calls(apply)).toHaveLength(5)
        scenario.withholdReadback = false
        await user.click(verify)
        await waitFor(
            () => expect(screen.queryByRole('button', {name: 'Проверить сохранение'})).toBeNull(),
            ready,
        )
        expect(calls(apply)).toHaveLength(5)
        expect(calls(apply)[4]?.data).toMatchObject({
            mutation: {
                action: 'paste-direction',
                fulcrumNo: 1,
                direction: 'Vert',
                clipboardItems: [original[1]],
            },
        })
        expect(saved()?.items[4]).toMatchObject({
            measurementConfig: {standard: {fulcrumNo: 1, direction: 'Vert'}},
        })
    },
    35000,
)
