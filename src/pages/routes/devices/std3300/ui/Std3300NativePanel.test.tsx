import {QueryClient, QueryClientProvider, useQuery} from '@tanstack/react-query'
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useState} from 'react'
import {createMemoryRouter, Link, RouterProvider, useSearchParams} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiMethods, ApiResponseError, diezApi, queryKeys} from '@/shared/api'

import {parseRoutes} from '../../../api/parsers'
import {useRouteNavigation} from '../../../hooks/useRouteProtection'
import {wireRoute} from '../../../Tests/fixtures'
import {std3300NativeEditor, type Std3300NativeRoute} from '../api/std3300-native-editor'
import {Std3300NativePanel} from './Std3300NativePanel'

const snapshot = {deviceType: 'STD3300'}
const wireItem = wireRoute.items[0]!
const point = {
    ...wireItem,
    measurementConfig: {standard: {...wireItem.measurementConfig.standard, deviceType: 'STD3300'}},
}
const shown = parseRoutes([{...wireRoute, deviceSnapshot: snapshot, items: [point]}], 12)[0]!
const native: Std3300NativeRoute = {
    uid: 12,
    id: 8,
    name: wireRoute.name,
    routeTypeId: 17,
    routeContractVersion: 11,
    deviceSnapshot: snapshot,
    std3300Editor: {usedChannels: 1},
    targetDeviceTypeCode: 18,
    items: [
        {
            ...point,
            deviceId: null,
            devicePath: null,
            std3300ParameterBlockSha256: 'A'.repeat(64),
            std3300SemanticScalarRecognitionStatus: 'FullyRecognizedEditable',
            std3300SemanticScalarEditingSupported: true,
            std3300SemanticScalars: [
                {
                    ordinal: 0,
                    nativeStartSlot: 0,
                    nativeSlotCount: 1,
                    mode: 'WaveRms',
                    modeEditable: false,
                    units: 'Acceleration',
                    unitsEditable: true,
                    filterFrequency: 20,
                    filterFrequencyEditable: false,
                    upperFrequency: 1000,
                    upperFrequencyEditable: true,
                },
            ],
        },
    ],
}

function open(switchable = false) {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'})
    const queryClient = new QueryClient()
    const listKey = queryKeys.routesEditor.list(shown.uid, false)
    queryClient.setQueryData(listKey, [shown])
    const fetchList = vi.fn<() => Promise<(typeof shown)[]>>(async () => {
        throw new Error('Список маршрутов недоступен.')
    })
    const page = {
        routeNavigation: {
            blocker: {
                state: 'unblocked' as const,
                location: undefined,
                proceed: undefined,
                reset: undefined,
            },
            setProtection: () => {},
            prepareTransition: () => async () => {},
        },
    }
    function Workspace() {
        const [other, setOther] = useState(false)
        const [formActions, setFormActions] = useState<HTMLDivElement | null>(null)
        const {data} = useQuery({
            queryKey: listKey,
            queryFn: fetchList,
            staleTime: Infinity,
            retry: false,
        })
        const route = data?.[0] ?? shown
        return (
            <>
                {switchable && (
                    <button onClick={() => setOther((value) => !value)}>Другая функция</button>
                )}
                <div role="toolbar" aria-label="Действия маршрута" ref={setFormActions} />
                <Std3300NativePanel
                    route={route}
                    item={other ? {...route.items[0]!, id: 92} : route.items[0]!}
                    page={page}
                    reason=""
                    formActions={formActions}
                />
            </>
        )
    }
    render(
        <QueryClientProvider client={queryClient}>
            <Workspace />
        </QueryClientProvider>,
    )
    return {queryClient, listKey, fetchList}
}

afterEach(() => {
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

test('записывает только разрешённое поле выбранного нативного параметра', async () => {
    vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(true)
    vi.spyOn(std3300NativeEditor, 'read').mockResolvedValue(native)
    const apply = vi.spyOn(std3300NativeEditor, 'apply').mockResolvedValue(native)
    const user = userEvent.setup()
    open()

    const form = within(await screen.findByRole('form', {name: 'Нативные параметры СТД-3300'}))
    expect(form.queryByRole('combobox', {name: 'Частота фильтра'})).toBeNull()
    expect(form.getByText('20 Гц')).toBeVisible()
    await user.click(form.getByRole('combobox', {name: 'Единицы измерения'}))
    await user.click(await screen.findByRole('option', {name: 'мм/с'}))
    const actions = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    expect(form.queryByRole('button', {name: 'Сохранить параметры'})).toBeNull()
    await user.click(actions.getByRole('button', {name: 'Отменить изменения'}))
    expect(form.getByRole('combobox', {name: 'Единицы измерения'})).toHaveTextContent('м/с²')
    expect(apply).not.toHaveBeenCalled()
    await user.click(form.getByRole('combobox', {name: 'Единицы измерения'}))
    await user.click(await screen.findByRole('option', {name: 'мм/с'}))
    await user.click(actions.getByRole('button', {name: 'Сохранить'}))

    await waitFor(() =>
        expect(apply).toHaveBeenCalledWith({
            base: native,
            itemId: point.id,
            sha: 'A'.repeat(64),
            change: {ordinal: 0, units: 'Speed'},
        }),
    )
})

test('сохраняет нативный черновик при смене функции и пишет только исходную функцию', async () => {
    vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(true)
    const second = {...native.items[0]!, id: 92, std3300ParameterBlockSha256: 'B'.repeat(64)}
    vi.spyOn(std3300NativeEditor, 'read').mockResolvedValue({
        ...native,
        items: [native.items[0]!, second],
    })
    const apply = vi.spyOn(std3300NativeEditor, 'apply').mockResolvedValue(native)
    const user = userEvent.setup()
    open(true)
    const form = within(await screen.findByRole('form', {name: 'Нативные параметры СТД-3300'}))
    await user.click(form.getByRole('combobox', {name: 'Единицы измерения'}))
    await user.click(await screen.findByRole('option', {name: 'мм/с'}))
    await user.click(screen.getByRole('button', {name: 'Другая функция'}))
    const actions = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    expect(actions.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(apply).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', {name: 'Другая функция'}))
    expect(
        within(screen.getByRole('form', {name: 'Нативные параметры СТД-3300'})).getByRole(
            'combobox',
            {name: 'Единицы измерения'},
        ),
    ).toHaveTextContent('мм/с')
    await user.click(actions.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(apply).toHaveBeenCalledWith(
            expect.objectContaining({itemId: point.id, sha: 'A'.repeat(64)}),
        ),
    )
})

test('переходит между нативными функциями без записи и защищает выход из маршрута', async () => {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'})
    vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(true)
    const second = {...native.items[0]!, id: 92, std3300ParameterBlockSha256: 'B'.repeat(64)}
    vi.spyOn(std3300NativeEditor, 'read').mockResolvedValue({
        ...native,
        items: [native.items[0]!, second],
    })
    const apply = vi.spyOn(std3300NativeEditor, 'apply').mockResolvedValue(native)
    const client = new QueryClient()
    function Workspace() {
        const [params] = useSearchParams()
        const routeNavigation = useRouteNavigation()
        const [actions, setActions] = useState<HTMLDivElement | null>(null)
        const item =
            params.get('function') === '92' ? {...shown.items[0]!, id: 92} : shown.items[0]!
        return (
            <>
                <Link to="?function=92">Вторая функция</Link>
                <Link to="?function=81">Первая функция</Link>
                <Link to="/outside">Выйти</Link>
                <div role="toolbar" aria-label="Действия маршрута" ref={setActions} />
                <Std3300NativePanel
                    route={shown}
                    item={item}
                    page={{routeNavigation} as never}
                    reason=""
                    formActions={actions}
                />
            </>
        )
    }
    const router = createMemoryRouter(
        [
            {path: '/routes', element: <Workspace />},
            {path: '/outside', element: <p>Другая страница</p>},
        ],
        {initialEntries: ['/routes?function=81']},
    )
    render(
        <QueryClientProvider client={client}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    )
    const user = userEvent.setup()
    const form = within(await screen.findByRole('form', {name: 'Нативные параметры СТД-3300'}))
    await user.click(form.getByRole('combobox', {name: 'Единицы измерения'}))
    await user.click(await screen.findByRole('option', {name: 'мм/с'}))
    await user.click(screen.getByRole('link', {name: 'Вторая функция'}))
    expect(
        screen.queryByRole('dialog', {name: 'Есть несохранённые изменения'}),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', {name: 'Выйти'}))
    await user.click(
        within(await screen.findByRole('dialog', {name: 'Есть несохранённые изменения'})).getByRole(
            'button',
            {name: 'Остаться'},
        ),
    )
    await user.click(screen.getByRole('link', {name: 'Первая функция'}))
    expect(
        within(await screen.findByRole('form', {name: 'Нативные параметры СТД-3300'})).getByRole(
            'combobox',
            {name: 'Единицы измерения'},
        ),
    ).toHaveTextContent('мм/с')
    expect(apply).not.toHaveBeenCalled()
    router.dispose()
    client.clear()
})

test('не записывает нативный черновик при изменении хеша исходной функции', async () => {
    vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(true)
    vi.spyOn(std3300NativeEditor, 'read').mockResolvedValue(native)
    const apply = vi.spyOn(std3300NativeEditor, 'apply').mockResolvedValue(native)
    const user = userEvent.setup()
    const {queryClient} = open()
    const form = within(await screen.findByRole('form', {name: 'Нативные параметры СТД-3300'}))
    await user.click(form.getByRole('combobox', {name: 'Единицы измерения'}))
    await user.click(await screen.findByRole('option', {name: 'мм/с'}))
    await act(() =>
        queryClient.setQueryData(queryKeys.routesEditor.std3300Native.route(12, 8), {
            ...native,
            items: [{...native.items[0]!, std3300ParameterBlockSha256: 'C'.repeat(64)}],
        }),
    )
    expect(form.getByRole('combobox', {name: 'Единицы измерения'})).toHaveTextContent('мм/с')
    await waitFor(() =>
        expect(
            within(screen.getByRole('toolbar', {name: 'Действия маршрута'})).getByRole('button', {
                name: 'Сохранить',
            }),
        ).toBeDisabled(),
    )
    expect(apply).not.toHaveBeenCalled()
})

test('показывает исходную функцию только для чтения, если сервер не подтвердил правку', async () => {
    vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(false)
    const read = vi.spyOn(std3300NativeEditor, 'read')
    open()

    expect(
        await screen.findByText('Редактирование параметров СТД-3300 пока недоступно.'),
    ).toBeVisible()
    expect(screen.getByRole('form', {name: 'Параметры функции'})).toBeVisible()
    const actions = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    expect(actions.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(read).not.toHaveBeenCalled()
})

test('сохраняет имя нативной функции через шапку, когда правка параметров недоступна', async () => {
    vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(false)
    const nativeWrite = vi.spyOn(std3300NativeEditor, 'apply')
    const saved = {
        ...point,
        measurementConfig: {
            standard: {...point.measurementConfig.standard, displayName: 'Мой замер'},
        },
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.saveStd3300FunctionDisplayName)
            return parse({
                success: true,
                uid: 12,
                measureRouteId: 8,
                itemId: point.id,
                displayName: 'Мой замер',
            })
        return parse([{...wireRoute, deviceSnapshot: snapshot, items: [saved]}])
    })
    const user = userEvent.setup()
    const {queryClient, listKey, fetchList} = open()
    const name = await screen.findByRole('textbox', {name: 'Имя в маршруте'})
    await user.clear(name)
    await user.type(name, 'Мой замер')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                method: apiMethods.saveStd3300FunctionDisplayName,
                data: expect.objectContaining({
                    displayName: 'Мой замер',
                    expectedDisplayName: null,
                }),
            }),
            expect.any(Function),
            expect.any(Object),
        ),
    )
    expect(nativeWrite).not.toHaveBeenCalled()
    await waitFor(() =>
        expect(queryClient.getQueryData(listKey)).toMatchObject([
            {items: [{measurementConfig: {standard: {displayName: 'Мой замер'}}}]},
        ]),
    )
    expect(fetchList).not.toHaveBeenCalled()
})

test.each(['readback', 'write-response'] as const)(
    'после записи при сбое %s обновляет имя без повторной записи',
    async (failure) => {
        vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(false)
        const displayName = 'Мой замер'
        let reads = 0
        let writes = 0
        vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
            if (method === apiMethods.saveStd3300FunctionDisplayName) {
                writes += 1
                if (failure === 'write-response') throw new Error('Ответ на запись потерян.')
                return parse({
                    success: true,
                    uid: 12,
                    measureRouteId: 8,
                    itemId: point.id,
                    displayName,
                })
            }
            if (method !== apiMethods.getMeasureRoutes) return parse({})
            reads += 1
            if (failure === 'readback' && reads === 1) throw new Error('Маршрут недоступен.')
            return parse([
                {
                    ...wireRoute,
                    deviceSnapshot: snapshot,
                    items: [
                        {
                            ...point,
                            measurementConfig: {
                                standard: {...point.measurementConfig.standard, displayName},
                            },
                        },
                    ],
                },
            ])
        })
        const user = userEvent.setup()
        const {queryClient, listKey} = open()
        const name = await screen.findByRole('textbox', {name: 'Имя в маршруте'})
        await user.clear(name)
        await user.type(name, displayName)
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))

        const refresh = await screen.findByRole('button', {name: 'Обновить имя'})
        expect(name).toHaveValue(displayName)
        expect(writes).toBe(1)
        await user.click(refresh)
        await waitFor(() =>
            expect(queryClient.getQueryData(listKey)).toMatchObject([
                {items: [{measurementConfig: {standard: {displayName}}}]},
            ]),
        )
        expect(writes).toBe(1)
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    },
)

test.each([false, true])(
    'при конфликте обновляет имя перед повторным подтверждением, первый запрос чтения недоступен: %s',
    async (firstReadFails) => {
        vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(false)
        const warning = vi.spyOn(toast, 'warning')
        const showError = vi.spyOn(toast, 'error')
        const writes: unknown[] = []
        let reads = 0
        let displayName = 'Имя коллеги'
        vi.spyOn(diezApi, 'request').mockImplementation(async ({method, data}, parse) => {
            if (method === apiMethods.saveStd3300FunctionDisplayName) {
                writes.push(data)
                if (writes.length === 1) throw new ApiResponseError('STD3300_DISPLAY_NAME_STALE')
                displayName = 'Мой замер'
                return parse({
                    success: true,
                    uid: 12,
                    measureRouteId: 8,
                    itemId: point.id,
                    displayName,
                })
            }
            if (method !== apiMethods.getMeasureRoutes) return parse({})
            reads += 1
            if (firstReadFails && reads === 1) throw new Error('Маршрут недоступен.')
            return parse([
                {
                    ...wireRoute,
                    deviceSnapshot: snapshot,
                    items: [
                        {
                            ...point,
                            measurementConfig: {
                                standard: {...point.measurementConfig.standard, displayName},
                            },
                        },
                    ],
                },
            ])
        })
        const user = userEvent.setup()
        const {queryClient, listKey} = open()
        const name = await screen.findByRole('textbox', {name: 'Имя в маршруте'})
        await user.clear(name)
        await user.type(name, 'Мой замер')
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        const refresh = firstReadFails
            ? await screen.findByRole('button', {name: 'Обновить имя'})
            : null
        expect(showError).toHaveBeenCalledTimes(Number(firstReadFails))
        expect(name).toHaveValue('Мой замер')
        expect(writes).toHaveLength(1)
        if (refresh) await user.click(refresh)

        await waitFor(() =>
            expect(warning).toHaveBeenCalledWith(expect.stringContaining('Имя коллеги')),
        )
        expect(name).toHaveValue('Мой замер')
        expect(writes).toEqual([expect.objectContaining({expectedDisplayName: null})])
        expect(queryClient.getQueryData(listKey)).toMatchObject([
            {items: [{measurementConfig: {standard: {displayName: 'Имя коллеги'}}}]},
        ])

        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() =>
            expect(queryClient.getQueryData(listKey)).toMatchObject([
                {items: [{measurementConfig: {standard: {displayName: 'Мой замер'}}}]},
            ]),
        )
        expect(writes[1]).toMatchObject({
            expectedDisplayName: 'Имя коллеги',
            displayName: 'Мой замер',
        })
    },
)

test('не обновляет кэш после завершения сеанса во время чтения сохранённого имени', async () => {
    vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(false)
    const success = vi.spyOn(toast, 'success')
    let finishRead: (() => void) | undefined
    const pendingRead = new Promise<void>((resolve) => {
        finishRead = resolve
    })
    const displayName = 'Мой замер'
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.saveStd3300FunctionDisplayName)
            return parse({success: true, uid: 12, measureRouteId: 8, itemId: point.id, displayName})
        if (method !== apiMethods.getMeasureRoutes) return parse({})
        await pendingRead
        return parse([
            {
                ...wireRoute,
                deviceSnapshot: snapshot,
                items: [
                    {
                        ...point,
                        measurementConfig: {
                            standard: {...point.measurementConfig.standard, displayName},
                        },
                    },
                ],
            },
        ])
    })
    const user = userEvent.setup()
    const {queryClient, listKey} = open()
    const name = await screen.findByRole('textbox', {name: 'Имя в маршруте'})
    const original = (name as HTMLInputElement).value
    await user.clear(name)
    await user.type(name, displayName)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({method: apiMethods.getMeasureRoutes}),
            expect.any(Function),
            expect.any(Object),
        ),
    )

    await act(async () => {
        useSessionStore.getState().clearSession()
        finishRead?.()
    })
    expect(queryClient.getQueryData(listKey)).toEqual([shown])
    expect(name).toHaveValue(original)
    expect(success).not.toHaveBeenCalled()
})

test('проверяет длину имени нативной функции до отправки', async () => {
    vi.spyOn(std3300NativeEditor, 'capabilities').mockResolvedValue(false)
    const request = vi
        .spyOn(diezApi, 'request')
        .mockRejectedValue(new Error('Нет сервера в тесте.'))
    const user = userEvent.setup()
    open()
    const name = await screen.findByRole('textbox', {name: 'Имя в маршруте'})
    const original = (name as HTMLInputElement).value
    fireEvent.change(name, {target: {value: 'а'.repeat(21)}})
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'))
    expect(
        request.mock.calls.some(
            ([call]) => call.method === apiMethods.saveStd3300FunctionDisplayName,
        ),
    ).toBe(false)
    await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
    expect(name).toHaveValue(original)
    expect(name).not.toHaveAttribute('aria-invalid', 'true')
})
