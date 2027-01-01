import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {StrictMode} from 'react'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    type diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

import type {JsonObject, MeasureRoute} from '../../../model/types'
import {unitWithNumbers} from '../../../Tests/fulcrum-fixture'
import {newFalconFormFields} from '../../falcon/model/falcon-form'
import {newFalconItem} from '../../falcon/utils/falcon-function'
import type {RouteFunctionMutation} from '../../manual/api/route-function-editor-repository'
import {newStd510FormFields} from '../model/std510-form'
import {newStd510Item} from '../utils/std510-function'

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
        {id: 'unit:12', sourceId: '12', name: 'Насос', parentId: null, kind: 'unit', order: 0},
    ],
}))
vi.mock('@/features/equipment-tree/api/equipment-dto-parser', async (importOriginal) => ({
    ...(await importOriginal()),
    parseUnitList: (data: unknown) => data,
}))
vi.mock('@/features/equipment-tree/utils/utils', async (importOriginal) => ({
    ...(await importOriginal()),
    parseEquipmentList: (data: unknown) => data,
}))
vi.mock('@/features/equipment-tree/api/equipment-repository', () => ({
    equipmentRepository: {
        getPlacements: async () => [],
        getUnits: async () => [
            {id: 'unit:12', sourceId: '12', name: 'Насос', parentId: null, kind: 'unit', order: 0},
        ],
    },
}))

const item = {
    ...newStd510Item(
        {
            fulcrumNo: 1,
            direction: 'Vert',
            mode: 'Ordinary',
            units: 'Accel',
            upperFreq: 1000,
            filterFreq: 0,
            size: 8192,
            synchronized: false,
            comment: '',
            warnLimit: 20,
            alarmLimit: 40,
        },
        'НС1',
    ),
    id: 91,
}
const header = {
    id: 8,
    uid: 12,
    routeTypeId: 17,
    targetDeviceTypeCode: 22,
    name: 'Обход',
    deviceSnapshot: null,
}
const routers: ReturnType<typeof createMemoryRouter>[] = []

afterEach(() => {
    routers.forEach((router) => router.dispose())
    routers.length = 0
    queryClient.clear()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
    requestApi.mockReset()
})

function open(
    populated: boolean,
    outcome:
        | 'ok'
        | 'referenced'
        | 'timeout'
        | 'timeout-applied'
        | 'timeout-second'
        | 'rejected-second'
        | 'concurrent-second' = 'ok',
    targetDeviceTypeCode: 16 | 22 = 22,
    strict = false,
    fixture: {
        routeKind?: 'MAIN' | 'SPECIAL' | 'RMS'
        twoFunctions?: boolean
        boundFunction?: boolean
        historicalFalconSignal?: boolean
        standardRoute?:
            | 'ok'
            | 'timeout-applied'
            | 'timeout-drift'
            | 'timeout-unchanged'
            | 'timeout-binding'
            | 'rejected'
            | 'preview-drift'
    } = {},
) {
    const routeKind = fixture.routeKind ?? 'MAIN'
    const kindName = {MAIN: 'Основной', SPECIAL: 'Специальный', RMS: 'СКЗ'}[routeKind]
    const previewMethod =
        targetDeviceTypeCode === 16
            ? apiMethods.previewFalconStandardRoute
            : apiMethods.previewStd510StandardRoute
    const applyMethod =
        targetDeviceTypeCode === 16
            ? apiMethods.applyFalconStandardRoute
            : apiMethods.applyStd510StandardRoute
    const selectedHeader = {...header, targetDeviceTypeCode}
    const unbound =
        targetDeviceTypeCode === 16
            ? {
                  ...newFalconItem(
                      fixture.historicalFalconSignal
                          ? {...newFalconFormFields(1), inputKind: 'Signal', size: 4096}
                          : newFalconFormFields(1),
                      'НС1',
                  ),
                  id: 91,
              }
            : item
    const original = fixture.boundFunction
        ? {...unbound, deviceId: 7, devicePath: 'F01/Vert'}
        : unbound
    const second =
        targetDeviceTypeCode === 16
            ? newFalconItem(newFalconFormFields(2), 'НС1')
            : newStd510Item({...newStd510FormFields(2), direction: 'Vert'}, 'НС1')
    let saved: (typeof header & {items: JsonObject[]}) | null = {
        ...selectedHeader,
        items: populated
            ? [original, ...(fixture.twoFunctions ? [{...second, id: 92, sortOrder: 1}] : [])]
            : [],
    }
    const updates: RouteFunctionMutation[] = []
    const generatorCalls: string[] = []
    const sha = {sourceSemanticSha256: 'A'.repeat(64), planSemanticSha256: 'B'.repeat(64)}
    let pending: typeof saved | undefined
    const requests = requestApi.mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getList)
            return parse(
                request.iface === 'unit'
                    ? [{...unitWithNumbers(12, [1]), unitid: 'НС1', name: 'Насос'}]
                    : request.iface === 'catalog'
                      ? [{id: 3, type: 'route'}]
                      : [{id: 17, catalog_id: 3, name: kindName}],
            )
        if (request.method === apiMethods.getDevices) return parse([])
        if (request.method === apiMethods.getUnits) return parse([{id: 12, channels: []}])
        if (request.method === apiMethods.getMeasureRoutes)
            return parse(
                saved
                    ? [
                          request.iface === apiIfaces.diaes
                              ? {
                                    ...saved,
                                    routeContractVersion: 5,
                                    items: saved.items.map((item) => {
                                        const shown = {...item}
                                        delete shown.deviceId
                                        delete shown.devicePath
                                        return shown
                                    }),
                                }
                              : saved,
                      ]
                    : [],
            )
        if (request.method === apiMethods.getStd500FrontendCapabilities)
            throw new Error('Нет генератора СТД-500')
        if (request.method === apiMethods.std500RouteEditorMutationRequest) {
            generatorCalls.push(request.method)
            throw new Error('Генерация не ожидается')
        }
        if (request.method === previewMethod && fixture.standardRoute) {
            if (fixture.standardRoute === 'preview-drift')
                saved = {...saved!, items: [{...item, tagAddr: 'Изменено другим оператором'}]}
            const plannedItem = {...unbound, id: -1}
            return parse({
                ...sha,
                uid: 12,
                measureRouteId: 8,
                routeKind,
                readOnly: true,
                items: [plannedItem],
                plannedMeasureRoute: {...selectedHeader, items: [plannedItem]},
            })
        }
        if (request.method === applyMethod && fixture.standardRoute) {
            if (fixture.standardRoute === 'rejected')
                throw new ApiResponseError('STD510_STANDARD_PREVIEW_STALE')
            if (fixture.standardRoute === 'timeout-unchanged') throw new Error('TIMEOUT')
            saved = {...selectedHeader, items: [{...unbound, id: 192}]}
            if (fixture.standardRoute === 'timeout-binding') {
                saved.items[0] = {...saved.items[0]!, deviceId: 44}
                throw new Error('TIMEOUT')
            }
            if (fixture.standardRoute === 'timeout-drift') {
                saved.items[0] = {...saved.items[0]!, tagAddr: 'Изменено'}
                throw new Error('TIMEOUT')
            }
            if (fixture.standardRoute === 'timeout-applied') throw new Error('TIMEOUT')
            return parse({success: true, exactReadback: true, measureRouteId: 8})
        }
        if (
            request.method === apiMethods.previewMeasureRouteFunctionEdit ||
            request.method === apiMethods.applyMeasureRouteFunctionEdit
        ) {
            const {mutation} = request.data as unknown as {mutation: RouteFunctionMutation}
            const adding = mutation.action === 'add'
            const deleting = mutation.action === 'delete'
            const groupDeleting =
                mutation.action === 'delete-fulcrum' || mutation.action === 'delete-direction'
            const groupRemoved = groupDeleting
                ? saved!.items
                      .filter((row) => {
                          const cfg = (
                              row.measurementConfig as {
                                  standard: {fulcrumNo: number; direction: string}
                              }
                          ).standard
                          return (
                              cfg.fulcrumNo === mutation.fulcrumNo &&
                              (mutation.action === 'delete-fulcrum' ||
                                  cfg.direction === mutation.direction)
                          )
                      })
                      .map((row) => row.id)
                : []
            const nextItems = adding
                ? [...(saved?.items ?? []), {...mutation.item, sortOrder: saved?.items.length ?? 0}]
                : deleting
                  ? saved!.items.filter((row) => row.id !== mutation.itemId)
                  : groupDeleting
                    ? saved!.items.filter((row) => !groupRemoved.includes(row.id))
                    : mutation.action === 'edit'
                      ? saved!.items.map((row) =>
                            row.id === mutation.itemId ? mutation.item : row,
                        )
                      : saved!.items
            const planned = {
                ...selectedHeader,
                items: nextItems,
            }
            const record = {
                ...sha,
                success: true,
                uid: 12,
                measureRouteId: 8,
                targetDeviceTypeCode,
                action: mutation.action,
                routeRemovalOnEmpty: false,
                routeEmptyAfterDelete: nextItems.length === 0 && !adding,
                deviceIoStarted: false,
                changedItemId: mutation.action === 'edit' ? mutation.itemId : null,
                addedTemporaryItemId: adding ? -1 : null,
                removedItemIds: deleting ? [mutation.itemId] : groupRemoved,
            }
            if (request.method === apiMethods.previewMeasureRouteFunctionEdit)
                return parse({
                    ...record,
                    stage: 'route48-g3c2-function-editor',
                    readOnly: true,
                    plannedMeasureRoute: planned,
                })
            updates.push(mutation)
            if (outcome === 'timeout') throw new Error('TIMEOUT')
            if (outcome === 'timeout-applied') {
                saved = planned
                throw new Error('TIMEOUT')
            }
            if (outcome === 'concurrent-second' && updates.length === 2) {
                saved = {
                    ...saved!,
                    items: saved!.items.map((row) =>
                        row.id === 91 ? {...row, tagAddr: 'Изменение другого оператора'} : row,
                    ),
                }
                throw new ApiResponseError('ROUTE48_G3C2_STALE_PLAN_SHA')
            }
            if (outcome === 'rejected-second' && updates.length === 2)
                throw new ApiResponseError('ROUTE48_G3C2_STALE_PLAN_SHA')
            if (outcome === 'timeout-second' && updates.length === 2) {
                pending = planned
                throw new Error('TIMEOUT')
            }
            if (outcome === 'referenced')
                throw new ApiResponseError('ROUTE48_G3C2_EMPTY_ROUTE_REFERENCED_BY_DIAGNOSIS_ROUTE')
            const persistedItemId = populated ? 92 : 91
            saved = {
                ...planned,
                items: nextItems.map((row) =>
                    row.id === -1 ? {...row, id: persistedItemId} : row,
                ),
            }
            return parse({
                ...record,
                stage: 'route48-g3c2-function-edit',
                phase: 'apply-readback',
                exactReadback: true,
                apiWriteReturned: true,
                persistedItemId: adding ? persistedItemId : null,
                writeResult: deleting
                    ? {routeDeleted: false}
                    : adding
                      ? {itemIdMap: {'-1': persistedItemId}}
                      : {},
            })
        }
        throw new Error('Неизвестный метод: ' + request.method)
    })
    useSessionStore
        .getState()
        .setSession({user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'})
    const router = createMemoryRouter(routes, {
        initialEntries: [`/routes?node=unit%3A12&route=8${populated ? '&function=91' : ''}`],
    })
    routers.push(router)
    render(
        strict ? (
            <StrictMode>
                <RouterProvider router={router} />
            </StrictMode>
        ) : (
            <RouterProvider router={router} />
        ),
        {wrapper: AppProviders},
    )
    return {
        router,
        requests,
        updates,
        generatorCalls,
        original,
        saved: () => saved,
        completePending: () => {
            if (pending) saved = pending
        },
    }
}

test.each([
    [22, 'СТД-510', 'MAIN', 'ok'],
    [22, 'СТД-510', 'MAIN', 'timeout-applied'],
    [16, 'Falcon', 'MAIN', 'ok'],
    [16, 'Falcon', 'SPECIAL', 'ok'],
    [16, 'Falcon', 'RMS', 'timeout-applied'],
] as const)(
    'стандартный маршрут %i %s %s подтверждается и перечитывается: %s',
    async (code, label, routeKind, outcome) => {
        const success = vi.spyOn(toast, 'success')
        const {requests} = open(true, 'ok', code, false, {standardRoute: outcome, routeKind})
        const user = userEvent.setup()
        const button = await screen.findByRole('button', {name: 'Стандартный маршрут'})
        await waitFor(() => expect(button).toBeEnabled())
        await user.click(button)
        expect(await screen.findByText(`Маршрут ${label} существует. Заменить?`)).toBeVisible()
        await user.click(screen.getByRole('button', {name: 'Применить'}))
        if (outcome === 'timeout-applied') {
            const verify = await screen.findByRole('button', {name: 'Проверить сохранение'})
            await user.click(verify)
        }
        await waitFor(() =>
            expect(success).toHaveBeenCalledWith(`Стандартный маршрут ${label} сформирован.`),
        )
        expect(screen.queryByRole('button', {name: 'Проверить сохранение'})).toBeNull()
        await waitFor(() =>
            expect(
                requests.mock.calls.filter(
                    ([req]) =>
                        req.method ===
                        (code === 22
                            ? apiMethods.applyStd510StandardRoute
                            : apiMethods.applyFalconStandardRoute),
                ),
            ).toHaveLength(1),
        )
    },
)

test.each(['timeout-drift', 'timeout-unchanged', 'timeout-binding'] as const)(
    'Falcon после %s сохраняет возможность проверки без повторного применения',
    async (standardRoute) => {
        const {requests} = open(true, 'ok', 16, false, {standardRoute})
        const user = userEvent.setup()
        await user.click(await screen.findByRole('button', {name: 'Стандартный маршрут'}))
        await user.click(await screen.findByRole('button', {name: 'Применить'}))
        await user.click(await screen.findByRole('button', {name: 'Проверить сохранение'}))
        expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
        expect(
            requests.mock.calls.filter(
                ([req]) => req.method === apiMethods.applyFalconStandardRoute,
            ),
        ).toHaveLength(1)
        expect(screen.getByRole('button', {name: 'Проверить сохранение'})).toBeEnabled()
    },
)

test('явный отказ стандартного маршрута снимает блокировку записи', async () => {
    const {requests} = open(true, 'ok', 22, false, {standardRoute: 'rejected'})
    const user = userEvent.setup()
    const button = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    await user.click(await screen.findByRole('button', {name: 'Применить'}))
    await waitFor(() =>
        expect(
            requests.mock.calls.filter(
                ([req]) => req.method === apiMethods.applyStd510StandardRoute,
            ),
        ).toHaveLength(1),
    )
    await waitFor(() => expect(button).toBeEnabled())
    expect(screen.queryByRole('button', {name: 'Проверить сохранение'})).toBeNull()
})

test('изменение перед предпросмотром не перезаписывается без подтверждения', async () => {
    const {requests} = open(true, 'ok', 22, false, {standardRoute: 'preview-drift'})
    const user = userEvent.setup()
    const button = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    await user.click(await screen.findByRole('button', {name: 'Применить'}))
    await waitFor(() =>
        expect(
            requests.mock.calls.some(
                ([req]) => req.method === apiMethods.previewStd510StandardRoute,
            ),
        ).toBe(true),
    )
    await waitFor(() => expect(button).toBeEnabled())
    expect(
        requests.mock.calls.some(([req]) => req.method === apiMethods.applyStd510StandardRoute),
    ).toBe(false)
})

async function saveFunction(user: ReturnType<typeof userEvent.setup>) {
    const adding = screen.queryByRole('form', {name: /^Добавить функцию /})
    const save = within(screen.getByRole('toolbar', {name: 'Действия маршрута'})).getByRole(
        'button',
        {name: adding ? 'Добавить' : 'Сохранить'},
    )
    await waitFor(() => expect(save).toBeEnabled(), {timeout: 5000})
    await user.click(save)
}

test.each([
    [16, 'верхним плюсом'],
    [22, 'верхним плюсом'],
    [16, 'из правой панели'],
    [22, 'из правой панели'],
] as const)('прибор %s добавляет функцию %s в выбранное направление', async (code, source) => {
    open(true, 'ok', code, true)
    const user = userEvent.setup()
    const toolbar = within(await screen.findByRole('toolbar', {name: /Действия с функциями/}))
    expect(toolbar.getByRole('button', {name: 'Добавить функцию'})).toBeEnabled()
    expect(toolbar.queryByRole('button', {name: 'Добавить функцию измерения'})).toBeNull()
    expect(toolbar.queryByRole('button', {name: 'Добавить опору'})).toBeNull()
    const label = code === 22 ? 'Вертикальное' : 'Горизонтальное'
    const direction = await screen.findByRole('button', {name: label})
    await user.click(direction)
    expect(direction).toHaveAttribute('aria-current', 'true')
    expect(toolbar.queryByRole('button', {name: 'Добавить функцию'})).toBeNull()
    expect(toolbar.getByRole('button', {name: 'Копировать маршрут направления'})).toBeEnabled()
    expect(toolbar.getByRole('button', {name: 'Вставить маршрут направления'})).toBeDisabled()
    expect(toolbar.queryAllByRole('button', {name: 'Удалить маршрут направления'})).toHaveLength(1)
    expect(screen.getByText('Выберите функцию')).toBeVisible()
    await user.click(
        source === 'верхним плюсом'
            ? toolbar.getByRole('button', {name: 'Добавить функцию измерения'})
            : screen.getByText('Добавить функцию измерения'),
    )
    const form = within(
        await screen.findByRole('form', {
            name: code === 22 ? 'Добавить функцию СТД-510' : 'Добавить функцию Falcon',
        }),
    )
    expect(screen.getByRole('button', {name: 'Добавить'})).toBeVisible()
    expect(screen.queryByText('Выберите функцию')).toBeNull()
    expect(form.getByRole('combobox', {name: 'Номер опоры'})).toHaveTextContent('1')
    expect(
        form.getByRole('combobox', {
            name: code === 22 ? 'Направление измерения' : 'Направление',
        }),
    ).toHaveTextContent(label)
})

test.each([
    [16, 'direction'],
    [16, 'fulcrum'],
    [22, 'direction'],
    [22, 'fulcrum'],
] as const)(
    'прибор %i удаляет маршрут %s без подтверждения и сохраняет соседние функции',
    async (code, kind) => {
        const {updates, saved} = open(true, 'ok', code, false, {twoFunctions: true})
        const user = userEvent.setup()
        const group =
            kind === 'direction'
                ? (
                      await screen.findAllByRole('button', {
                          name: code === 22 ? 'Вертикальное' : 'Горизонтальное',
                      })
                  )[0]!
                : await screen.findByRole('button', {name: 'Опора 1'})
        await user.click(group)
        const label = kind === 'direction' ? 'Удалить маршрут направления' : 'Удалить маршрут опоры'
        await user.click(await screen.findByRole('button', {name: label}))
        await waitFor(() => expect(updates).toHaveLength(1))
        expect(screen.queryByRole('dialog', {name: label + '?'})).not.toBeInTheDocument()
        expect(updates[0]).toMatchObject({
            action: kind === 'direction' ? 'delete-direction' : 'delete-fulcrum',
            fulcrumNo: 1,
        })
        await waitFor(() => expect(saved()?.items.map((row) => row.id)).toEqual([92]))
    },
)

test.each([16, 22] as const)(
    'удаление последнего направления прибора %i сохраняет пустой заголовок',
    async (code) => {
        const {updates, saved, router} = open(true, 'ok', code)
        const user = userEvent.setup()
        await user.click(
            await screen.findByRole('button', {
                name: code === 22 ? 'Вертикальное' : 'Горизонтальное',
            }),
        )
        await user.click(await screen.findByRole('button', {name: 'Удалить маршрут направления'}))
        await waitFor(() => expect(updates).toHaveLength(1))
        expect(
            screen.queryByRole('dialog', {name: 'Удалить маршрут направления?'}),
        ).not.toBeInTheDocument()
        await waitFor(() => expect(saved()?.items).toEqual([]))
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    },
)

test.each([16, 22] as const)(
    'прибор %s использует параметры последней выбранной функции для нового направления',
    async (code) => {
        const {router} = open(true, 'ok', code, false, {twoFunctions: true})
        const user = userEvent.setup()
        await selectFunction(router, 92)
        const selected = screen.getByRole('combobox', {name: 'Верхняя частота диапазона'})
        const expected = selected.textContent
        const support = screen.getByRole('button', {name: 'Опора 1'})
        await user.click(support)
        const direction = within(support.closest('[data-slot="collapsible"]')!).getByRole(
            'button',
            {
                name: code === 22 ? 'Вертикальное' : 'Горизонтальное',
            },
        )
        fireEvent.contextMenu(direction)
        await user.click(await screen.findByRole('menuitem', {name: 'Добавить функцию измерения'}))
        const form = within(
            await screen.findByRole('form', {
                name: code === 22 ? 'Добавить функцию СТД-510' : 'Добавить функцию Falcon',
            }),
        )
        expect(form.getByRole('combobox', {name: 'Верхняя частота диапазона'}).textContent).toBe(
            expected,
        )
        expect(form.getByRole('combobox', {name: 'Номер опоры'})).toHaveTextContent('1')
    },
)

test.each([16, 22] as const)(
    'прибор %s добавляет функцию из меню направления без повторного открытия после сохранения',
    async (code) => {
        const {router, updates, original, saved} = open(true, 'ok', code, true)
        const direction = code === 22 ? 'Vert' : 'Horz'
        const label = code === 22 ? 'Вертикальное' : 'Горизонтальное'
        const user = userEvent.setup()
        fireEvent.contextMenu(await screen.findByRole('button', {name: label}))
        await user.click(await screen.findByRole('menuitem', {name: 'Добавить функцию измерения'}))
        const form = within(
            await screen.findByRole('form', {
                name: code === 22 ? 'Добавить функцию СТД-510' : 'Добавить функцию Falcon',
            }),
        )
        expect(form.getByRole('combobox', {name: 'Номер опоры'})).toHaveTextContent('1')
        expect(
            form.getByRole('combobox', {
                name: code === 22 ? 'Направление измерения' : 'Направление',
            }),
        ).toHaveTextContent(label)
        await user.click(form.getByRole('combobox', {name: /^Режим (измерения|снятия)$/u}))
        await user.click(screen.getByRole('option', {name: 'Огибающая'}))
        await saveFunction(user)
        await waitFor(() =>
            expect(new URLSearchParams(router.state.location.search).get('function')).toBe('92'),
        )
        expect(updates).toMatchObject([
            {
                action: 'add',
                item: {measurementConfig: {standard: {fulcrumNo: 1, direction, mode: 'Rounded'}}},
            },
        ])
        expect(saved()?.items[0]).toEqual(original)
        expect(screen.queryByRole('form', {name: /^Добавить функцию/u})).toBeNull()
        expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeEnabled()
    },
    15000,
)

test.each([16, 22] as const)(
    'прибор %s добавляет функцию на опору вне конфигурации и сохраняет соседа',
    async (code) => {
        const {router, updates, original, saved} = open(true, 'ok', code)
        const user = userEvent.setup()
        await user.click(await screen.findByRole('button', {name: 'Добавить функцию'}))
        await user.click(screen.getByRole('combobox', {name: /^Режим (измерения|снятия)$/u}))
        await user.click(screen.getByRole('option', {name: 'Огибающая'}))
        await user.click(screen.getByRole('tab', {name: 'По номеру'}))
        const number = screen.getByRole('spinbutton', {name: 'Номер опоры'})
        await user.clear(number)
        await user.type(number, '1001')
        await saveFunction(user)
        await waitFor(() =>
            expect(new URLSearchParams(router.state.location.search).get('function')).toBe('92'),
        )
        expect(updates[0]).toMatchObject({
            action: 'add',
            item: {
                measurementConfig: {
                    standard: {fulcrumNo: 1001, mode: 'Rounded', legacyDeviceTypeField: code},
                },
            },
        })
        expect(saved()?.items[0]).toEqual(original)
        const beforeEdit = saved()?.items[1]
        expect(
            screen.queryByRole('button', {name: 'Редактировать функцию'}),
        ).not.toBeInTheDocument()
        const fulcrumSelector = screen.queryByRole('combobox', {name: 'Номер опоры'})
        const summary = screen.queryByText('Опора 1001 · Горизонтальное')
        expect(code === 16 ? summary : fulcrumSelector).toHaveTextContent('1001')
        expect(code === 16 ? fulcrumSelector : summary).not.toBeInTheDocument()
        await user.click(screen.getByRole('combobox', {name: 'Синхронизация'}))
        await user.click(screen.getByRole('option', {name: code === 16 ? 'Синхронизация' : 'Вкл.'}))
        await saveFunction(user)
        await waitFor(() => expect(updates).toHaveLength(2))
        expect(updates[1]).toMatchObject({
            action: 'edit',
            itemId: 92,
            item: {
                id: beforeEdit?.id,
                tagAddr: beforeEdit?.tagAddr,
                sortOrder: beforeEdit?.sortOrder,
                measurementConfig: {
                    standard: {fulcrumNo: 1001, mode: 'Rounded', legacySynchField: 1},
                },
            },
        })
        expect(saved()?.items[0]).toEqual(original)
        expect(saved()?.items[1]).toEqual(
            expect.objectContaining({
                id: 92,
                measurementConfig: expect.objectContaining({
                    standard: expect.objectContaining({fulcrumNo: 1001, legacySynchField: 1}),
                }),
            }),
        )
    },
    15000,
)

test('СТД-510 удаляет последнюю функцию, сохраняя пустой маршрут', async () => {
    const {router, updates, generatorCalls} = open(false)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Добавить функцию'}, {timeout: 5000}))
    await saveFunction(user)
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
    )
    expect(updates[0]).toMatchObject({
        action: 'add',
        item: {measurementConfig: {standard: {legacyAggregateIdentity: 'НС1'}}},
    })
    expect(generatorCalls).toHaveLength(0)

    await chooseEnvelope(user)
    await saveFunction(user)
    await waitFor(() => expect(screen.getByRole('button', {name: 'Удалить функцию'})).toBeEnabled())
    expect(updates[1]).toMatchObject({
        action: 'edit',
        itemId: 91,
        item: {measurementConfig: {standard: {legacyModeField: 2, filterFreq: 20}}},
    })

    await user.click(screen.getByRole('button', {name: 'Удалить функцию'}))
    await waitFor(() => expect(updates).toHaveLength(3))
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    expect(updates[2]).toEqual({action: 'delete', itemId: 91})
}, 15000)

test('Falcon добавляет первую функцию с параметрами Legacy и подтверждает постоянный ID', async () => {
    const {router, updates, generatorCalls} = open(false, 'ok', 16)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Добавить функцию'}, {timeout: 5000}))
    expect(await screen.findByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Сп1000п')
    expect(screen.getByRole('textbox', {name: 'Имя в анализаторе'})).toHaveValue('01гНС1__')
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('')
    await saveFunction(user)
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
    )
    expect(updates[0]).toMatchObject({
        action: 'add',
        item: {
            measurementConfig: {
                standard: {
                    legacyDeviceTypeField: 16,
                    inputKind: 'Spectrum',
                    mode: 'Ordinary',
                    upperFreq: 1000,
                    size: 800,
                    avgCount: 4,
                    legacyInputField: 50,
                },
            },
        },
    })
    expect(generatorCalls).toHaveLength(0)
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('')

    await chooseEnvelope(user)
    await saveFunction(user)
    await waitFor(() => expect(screen.getByRole('button', {name: 'Удалить функцию'})).toBeEnabled())
    expect(updates[1]).toMatchObject({
        action: 'edit',
        itemId: 91,
        item: {
            measurementConfig: {
                standard: {inputKind: 'Spectrum', mode: 'Rounded', legacyModeField: 2},
            },
        },
    })
    await user.click(screen.getByRole('button', {name: 'Удалить функцию'}))
    await waitFor(() => expect(updates).toHaveLength(3))
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    expect(updates[2]).toEqual({action: 'delete', itemId: 91})
}, 15000)

test('СТД-510 скрывает имя анализатора и сохраняет ручное имя при смене режима', async () => {
    const {router, updates} = open(true, 'ok', 22, false, {twoFunctions: true})
    const user = userEvent.setup()
    const name = await screen.findByRole('textbox', {name: 'Имя в маршруте'})
    expect(name).toHaveValue('Си1000п')
    expect(screen.queryByRole('textbox', {name: 'Имя в анализаторе'})).not.toBeInTheDocument()
    await user.clear(name)
    await user.type(name, 'Сигнал насоса')
    await chooseEnvelope(user)
    expect(name).toHaveValue('Сигнал насоса')
    await saveFunction(user)
    expect(await screen.findByRole('button', {name: 'Сигнал насоса · №91'})).toBeVisible()
    await selectFunction(router, 92)
    await selectFunction(router, 91)
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Сигнал насоса')
    expect(updates[0]).toMatchObject({
        action: 'edit',
        itemId: 91,
        item: {measurementConfig: {standard: {mode: 'Rounded', displayName: 'Сигнал насоса'}}},
    })
}, 15000)

test('Falcon сохраняет ручное имя отдельно и сбрасывает его при смене типа', async () => {
    const {router, updates} = open(true, 'ok', 16, false, {twoFunctions: true})
    const user = userEvent.setup()
    const name = () => screen.getByRole('textbox', {name: 'Имя в маршруте'})
    const analyzerName = () => screen.getByRole('textbox', {name: 'Имя в анализаторе'})
    expect(await screen.findByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Сп1000п')
    expect(analyzerName()).toHaveValue('01гНС1__')
    expect(analyzerName()).toHaveProperty('readOnly', true)
    await user.clear(name())
    await user.type(name(), 'Замер насоса')
    expect(analyzerName()).toHaveValue('01гНС1__')
    expect(screen.getByRole('button', {name: 'Замер насоса · №91'})).toBeVisible()
    expect(updates).toHaveLength(0)
    await saveFunction(user)
    expect(await screen.findByRole('button', {name: 'Замер насоса · №91'})).toBeVisible()
    expect(updates[0]).toMatchObject({
        action: 'edit',
        itemId: 91,
        item: {
            measurementConfig: {
                standard: {
                    displayName: 'Замер насоса',
                    legacyComment: '01гНС1__ Сп1000п;|[0.000000/0.000000]',
                },
            },
        },
    })

    await selectFunction(router, 92)
    await selectFunction(router, 91)
    expect(name()).toHaveValue('Замер насоса')
    await user.click(screen.getByRole('combobox', {name: 'Тип измерения'}))
    await user.click(await screen.findByRole('option', {name: 'Сигнал'}))
    expect(name()).toHaveValue('Си40000п')
    expect(screen.getByRole('button', {name: 'Си40000п · №91'})).toBeVisible()
    expect(updates).toHaveLength(1)
    expect(analyzerName()).toHaveValue('01гНС1__')
    await saveFunction(user)
    expect(await screen.findByRole('button', {name: 'Си40000п · №91'})).toBeVisible()
    expect(updates[1]).toMatchObject({
        action: 'edit',
        itemId: 91,
        item: {measurementConfig: {standard: {inputKind: 'Signal', displayName: null}}},
    })
}, 15000)

test('Falcon сохраняет исторический профиль при переименовании через общий черновик маршрута', async () => {
    const {updates, original} = open(true, 'ok', 16, false, {historicalFalconSignal: true})
    const user = userEvent.setup()
    const name = await screen.findByRole('textbox', {name: 'Имя в маршруте'})
    await user.clear(name)
    await user.type(name, 'Сигнал насоса')
    await saveFunction(user)
    expect(await screen.findByRole('button', {name: 'Сигнал насоса · №91'})).toBeVisible()
    expect(updates[0]).toEqual({
        action: 'edit',
        itemId: 91,
        item: {
            ...original,
            measurementConfig: {
                standard: {...original.measurementConfig.standard, displayName: 'Сигнал насоса'},
            },
        },
    })
}, 15000)

test('Falcon переносит перекрытие из спектра в сигнал и позволяет его изменить', async () => {
    const {updates} = open(false, 'ok', 16)
    const user = userEvent.setup()
    const overlap = () => screen.getByRole('combobox', {name: 'Перекрытие'})
    await user.click(await screen.findByRole('button', {name: 'Добавить функцию'}))
    await user.click(overlap())
    await user.click(screen.getByRole('option', {name: '75%'}))
    await user.click(screen.getByRole('combobox', {name: 'Тип измерения'}))
    await user.click(await screen.findByRole('option', {name: 'Сигнал'}))
    expect(overlap()).toHaveTextContent(/^75%$/)
    expect(overlap()).toBeEnabled()
    await saveFunction(user)
    expect(await screen.findByRole('button', {name: /Си40000п · №91/})).toBeVisible()
    expect(overlap()).toHaveTextContent(/^75%$/)
    expect(updates[0]).toMatchObject({
        action: 'add',
        item: {measurementConfig: {standard: {analysisOverlapPercent: 75, legacyInputField: 75}}},
    })

    await user.click(overlap())
    await user.click(screen.getByRole('option', {name: '50%'}))
    await saveFunction(user)
    expect(updates[1]).toMatchObject({
        action: 'edit',
        itemId: 91,
        item: {measurementConfig: {standard: {analysisOverlapPercent: 50, legacyInputField: 50}}},
    })
    expect(overlap()).toHaveTextContent(/^50%$/)
}, 15000)

test.each([
    ['Сигнал', {inputKind: 'Signal', mode: 'Ordinary', avgCount: 1, legacyInputField: 50}],
    ['Скаляр', {inputKind: 'Scalar', mode: 'Bearing', size: 1, legacyUnitsField: 13}],
] as const)(
    'Falcon создаёт функцию класса «%s» через тот же цикл G3.C2',
    async (label, expected) => {
        const {router, updates} = open(false, 'ok', 16)
        const user = userEvent.setup()
        await user.click(await screen.findByRole('button', {name: 'Добавить функцию'}))
        await user.click(screen.getByRole('combobox', {name: 'Тип измерения'}))
        await user.click(await screen.findByRole('option', {name: label}))
        await saveFunction(user)
        await waitFor(() =>
            expect(new URLSearchParams(router.state.location.search).get('function')).toBe('91'),
        )
        expect(updates[0]).toMatchObject({
            action: 'add',
            item: {measurementConfig: {standard: expected}},
        })
    },
)

test('последняя функция остаётся на сервере при ссылке из диагностического маршрута', async () => {
    const {router, updates} = open(true, 'referenced')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Удалить функцию'}))
    await waitFor(() => expect(updates).toHaveLength(1))
    expect(updates).toEqual([{action: 'delete', itemId: 91}])
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    expect(screen.getByRole('button', {name: 'Удалить функцию'})).toBeEnabled()
})

test('при неизвестном исходе смена выделения не снимает блокировку записи', async () => {
    const {router, updates} = open(true, 'timeout')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Удалить функцию'}))
    expect(await screen.findByRole('button', {name: 'Проверить сохранение'})).toBeVisible()
    await act(() => router.navigate('/routes?node=unit%3A12&route=8'))
    expect(await screen.findByRole('button', {name: 'Проверить сохранение'})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Добавить функцию'})).toBeDisabled()
    await user.click(screen.getByRole('button', {name: 'Проверить сохранение'}))
    expect(updates).toHaveLength(1)
})

function modeSelector() {
    return screen.getByRole('combobox', {name: /^Режим (измерения|снятия)$/u})
}

async function chooseEnvelope(user: ReturnType<typeof userEvent.setup>) {
    const mode = await screen.findByRole('combobox', {name: /^Режим (измерения|снятия)$/u})
    expect(mode).toBeEnabled()
    await user.click(mode)
    await user.click(await screen.findByRole('option', {name: 'Огибающая'}))
}

async function selectFunction(router: ReturnType<typeof createMemoryRouter>, id: number) {
    await act(() => router.navigate(`/routes?node=unit%3A12&route=8&function=${id}`))
    expect(new URLSearchParams(router.state.location.search).get('function')).toBe(String(id))
}

test.each([16, 22] as const)(
    'прибор %s хранит изменения двух функций до общей отмены, без серверного предпросмотра',
    async (code) => {
        const {router, requests, updates} = open(true, 'ok', code, false, {twoFunctions: true})
        const user = userEvent.setup()
        await chooseEnvelope(user)
        expect(screen.getByText('Есть несохранённые изменения')).toBeVisible()
        await selectFunction(router, 92)
        expect(modeSelector()).not.toHaveTextContent('Огибающая')
        await chooseEnvelope(user)
        await selectFunction(router, 91)
        expect(modeSelector()).toHaveTextContent('Огибающая')
        await selectFunction(router, 92)
        expect(modeSelector()).toHaveTextContent('Огибающая')
        await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
        expect(modeSelector()).not.toHaveTextContent('Огибающая')
        await selectFunction(router, 91)
        expect(modeSelector()).not.toHaveTextContent('Огибающая')
        expect(screen.queryByText('Есть несохранённые изменения')).not.toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        expect(
            requests.mock.calls.some(
                ([request]) => request.method === apiMethods.previewMeasureRouteFunctionEdit,
            ),
        ).toBe(false)
        expect(updates).toEqual([])
    },
    15000,
)

test('Falcon сохраняет две правки из общей шапки по очереди с независимым чтением', async () => {
    const {router, requests, updates, saved} = open(true, 'ok', 16, false, {twoFunctions: true})
    const user = userEvent.setup()
    await chooseEnvelope(user)
    await selectFunction(router, 92)
    await chooseEnvelope(user)
    await saveFunction(user)
    await waitFor(() =>
        expect(screen.queryByText('Есть несохранённые изменения')).not.toBeInTheDocument(),
    )
    expect(new URLSearchParams(router.state.location.search).get('function')).toBe('92')
    expect(updates).toMatchObject([
        {action: 'edit', itemId: 91, item: {measurementConfig: {standard: {mode: 'Rounded'}}}},
        {action: 'edit', itemId: 92, item: {measurementConfig: {standard: {mode: 'Rounded'}}}},
    ])
    expect(saved()?.items).toEqual(updates.map((update) => 'item' in update && update.item))

    const trace = requests.mock.calls.map(([request]) => request)
    const applyIndices = trace.flatMap(({method}, index) =>
        method === apiMethods.applyMeasureRouteFunctionEdit ? [index] : [],
    )
    expect(applyIndices).toHaveLength(2)
    for (const [index, applyIndex] of applyIndices.entries()) {
        const readbacks = trace
            .slice(applyIndex + 1, applyIndices[index + 1])
            .filter(({method}) => method === apiMethods.getMeasureRoutes)
        expect(readbacks.map(({iface}) => iface)).toEqual(
            expect.arrayContaining([apiIfaces.hub, apiIfaces.diaes]),
        )
    }
}, 15000)

test('после неизвестной записи второй функции проверка читает её и не повторяет APPLY', async () => {
    const {router, updates, completePending} = open(true, 'timeout-second', 22, false, {
        twoFunctions: true,
    })
    const user = userEvent.setup()
    await chooseEnvelope(user)
    await selectFunction(router, 92)
    await chooseEnvelope(user)
    await saveFunction(user)
    const verify = await screen.findByRole('button', {name: 'Проверить сохранение'})
    expect(screen.getByText('Есть несохранённые изменения')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(updates).toMatchObject([
        {action: 'edit', itemId: 91},
        {action: 'edit', itemId: 92},
    ])

    await user.click(verify)
    expect(await screen.findByRole('button', {name: 'Проверить сохранение'})).toBeVisible()
    expect(updates).toHaveLength(2)

    completePending()
    await user.click(await screen.findByRole('button', {name: 'Проверить сохранение'}))
    await waitFor(() =>
        expect(
            screen.queryByRole('button', {name: 'Проверить сохранение'}),
        ).not.toBeInTheDocument(),
    )
    expect(screen.queryByText('Есть несохранённые изменения')).not.toBeInTheDocument()
    expect(updates).toHaveLength(2)
}, 15000)

test('после отказа второй функции повторное сохранение пишет только оставшийся черновик', async () => {
    const {router, updates, saved} = open(true, 'rejected-second', 22, false, {twoFunctions: true})
    const user = userEvent.setup()
    await chooseEnvelope(user)
    await selectFunction(router, 92)
    await chooseEnvelope(user)
    await saveFunction(user)
    expect(
        await screen.findByText(/Подтверждено сохранение 1 из 2 функций/u, {}, {timeout: 5000}),
    ).toBeVisible()
    expect(updates).toMatchObject([
        {action: 'edit', itemId: 91},
        {action: 'edit', itemId: 92},
    ])
    expect(screen.getByText('Есть несохранённые изменения')).toBeVisible()
    expect(saved()?.items).toMatchObject([
        {measurementConfig: {standard: {mode: 'Rounded'}}},
        {measurementConfig: {standard: {mode: 'Ordinary'}}},
    ])

    await saveFunction(user)
    await waitFor(() =>
        expect(screen.queryByText('Есть несохранённые изменения')).not.toBeInTheDocument(),
    )
    expect(updates).toMatchObject([
        {action: 'edit', itemId: 91},
        {action: 'edit', itemId: 92},
        {action: 'edit', itemId: 92},
    ])
    expect(saved()?.items).toMatchObject([
        {measurementConfig: {standard: {mode: 'Rounded'}}},
        {measurementConfig: {standard: {mode: 'Rounded'}}},
    ])
}, 15000)

test.each([16, 22] as const)(
    'прибор %s редактирует привязанную функцию, даже если список не возвращает её адрес',
    async (code) => {
        const {updates, saved} = open(true, 'ok', code, false, {boundFunction: true})
        const user = userEvent.setup()
        await chooseEnvelope(user)
        await saveFunction(user)
        await waitFor(() =>
            expect(screen.queryByText('Есть несохранённые изменения')).not.toBeInTheDocument(),
        )
        expect(updates).toMatchObject([
            {
                action: 'edit',
                itemId: 91,
                item: {
                    deviceId: 7,
                    devicePath: 'F01/Vert',
                    measurementConfig: {standard: {mode: 'Rounded'}},
                },
            },
        ])
        expect(saved()?.items[0]).toMatchObject({deviceId: 7, devicePath: 'F01/Vert'})
    },
    15000,
)

test('после частичной записи редактор оставляет в списке более свежий серверный маршрут', async () => {
    const {router, updates} = open(true, 'concurrent-second', 22, false, {twoFunctions: true})
    const user = userEvent.setup()
    await chooseEnvelope(user)
    await selectFunction(router, 92)
    await chooseEnvelope(user)
    await saveFunction(user)
    await screen.findByText(/Подтверждено сохранение 1 из 2 функций/u, {}, {timeout: 5000})
    const list = () =>
        queryClient.getQueryData<MeasureRoute[]>(queryKeys.routesEditor.list(12, false))
    expect(list()?.[0]?.items[0]?.tagAddr).toBe('Изменение другого оператора')
    expect(screen.getByText('Есть несохранённые изменения')).toBeVisible()

    await saveFunction(user)
    await screen.findByText(/Отмените черновик и проверьте актуальные данные/u)
    expect(updates).toMatchObject([
        {action: 'edit', itemId: 91},
        {action: 'edit', itemId: 92},
    ])
}, 15000)

test('после потерянного ответа G3.C2 предупреждает о неподтверждённой истории', async () => {
    const warning = vi.spyOn(toast, 'warning')
    const {updates} = open(true, 'timeout-applied', 16)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Удалить функцию'}))
    await waitFor(() =>
        expect(warning).toHaveBeenCalledWith(
            expect.stringMatching(/Результат удаления подтверждён не полностью/i),
        ),
    )
    expect(updates).toHaveLength(1)
})
