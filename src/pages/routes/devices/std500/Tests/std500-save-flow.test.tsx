import {act, fireEvent, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'

import {
    openStd500,
    openStd500ManualCreation,
    persistEditorRoute,
    requests,
    respondToSave,
    respondWith,
    savedEditorRoute,
    setStoredRoutes,
} from '../../../Tests/editor-flow-fixture'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'

const writes = () =>
    requests.filter((request) => request.method === apiMethods.std500RouteSaveRequest)

async function addFirstSupport() {
    respondWith((route, mutation) => ({
        ...route,
        items: serverPreviewResponse(route, [mutation.targetFulcrumNo!]).measureRoute.items,
    }))
    await userEvent.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    expect(screen.getByRole('spinbutton', {name: 'Номер опоры'})).toHaveValue(1)
    await userEvent.click(screen.getByRole('button', {name: 'Добавить'}))
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Опора 1'})).toHaveAttribute(
            'aria-current',
            'true',
        ),
    )
    expect(writes()).toHaveLength(0)
}

test.each(['ссылка', 'Назад', 'быстрое «Назад»'])(
    'после сохранения нового маршрута восстанавливает постоянные ID (%s)',
    async (returnMethod) => {
        setStoredRoutes([])
        const user = userEvent.setup()
        const router = await openStd500ManualCreation()
        await addFirstSupport()
        await user.click(screen.getByRole('button', {name: 'Раскрыть Осевое'}))
        await user.click(screen.getByRole('button', {name: /· №-5$/}))
        await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
        await user.click(screen.getByRole('option', {name: 'Огибающая'}))
        await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
        const save = await screen.findByRole('button', {name: 'Сохранить и перейти'})
        if (returnMethod === 'быстрое «Назад»') {
            await act(async () => {
                const returned = new Promise<void>((resolve, reject) => {
                    const unsubscribe = router.subscribe(({location}) => {
                        if (location.pathname !== '/database') return
                        unsubscribe()
                        void Promise.resolve()
                            .then(() => router.navigate(-1))
                            .then(resolve, reject)
                    })
                })
                fireEvent.click(save)
                await returned
            })
        } else {
            await user.click(save)
            await screen.findByRole('link', {name: 'Рабочая база', current: 'page'})
            if (returnMethod === 'Назад') await act(() => router.navigate(-1))
            else await user.click(screen.getByRole('link', {name: 'Маршруты'}))
        }
        await waitFor(() =>
            expect(new URLSearchParams(router.state.location.search).get('route')).toBe('99'),
        )
        await waitFor(() =>
            expect(new URLSearchParams(router.state.location.search).get('function')).toBe('201'),
        )
        expect(screen.getByRole('button', {name: /· №201$/})).toHaveAttribute(
            'aria-current',
            'true',
        )
        expect(writes()).toHaveLength(1)
    },
    15000,
)

test('сохраняет изменение режима общим действием и переходит после проверки записи', async () => {
    const user = userEvent.setup()
    const router = await openStd500('/routes?node=unit%3A12&route=8&function=85')
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    expect(
        screen.queryByRole('button', {name: 'Сохранить параметры функции'}),
    ).not.toBeInTheDocument()
    expect(writes()).toHaveLength(0)
    await user.click(screen.getByRole('link', {name: 'Приём данных'}))
    const saveAndLeave = await screen.findByRole('button', {name: 'Сохранить и перейти'})
    await user.click(saveAndLeave)
    await waitFor(() => expect(router.state.location.pathname).toBe('/data-import'))
    expect(writes()).toHaveLength(1)
    expect(
        requests.some((request) => request.method === apiMethods.std500RouteEditorMutationRequest),
    ).toBe(false)
    expect(writes()[0]!.data).toMatchObject({
        measureRoute: {
            items: expect.arrayContaining([
                expect.objectContaining({
                    id: 85,
                    tagAddr: 'STD500 F01 Axial Rounded',
                    measurementConfig: {
                        standard: expect.objectContaining({
                            fulcrumNo: 1,
                            direction: 'Axial',
                            legacyDirectionField: 4,
                            mode: 'Rounded',
                            comment: 'Сформировано сервером',
                        }),
                    },
                }),
            ]),
        },
    })
})

test('при выбранном СТД-3300 продолжает и сохраняет маршрут СТД-500 без пересчёта', async () => {
    setStoredRoutes([{...savedEditorRoute, targetDeviceTypeCode: 21}])
    const user = userEvent.setup()
    await openStd500('/routes?node=unit%3A12&route=8&function=85', false, {
        id: 'type:18',
        name: 'STD-3300',
        model: 'STD-3300',
        family: 'STD3300',
        deviceTypeCode: 18,
    })
    const dialog = within(
        await screen.findByRole('dialog', {name: 'Маршрут создан для другого прибора'}),
    )
    expect(dialog.getByRole('button', {name: 'Да'})).toBeEnabled()
    await user.click(dialog.getByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    expect(writes()).toHaveLength(0)
    expect(screen.getByText('Выбранный прибор — STD-3300')).toBeVisible()

    const routesKey = queryKeys.routesEditor.list(12, false)
    const routesBeforeRefresh = queryClient.getQueryData(routesKey)
    act(() => {
        queryClient.setQueryData(routesKey, [])
    })
    await screen.findByText('Маршрут отсутствует в свежем списке')
    expect(screen.queryByRole('combobox', {name: 'Режим измерения'})).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    act(() => {
        queryClient.setQueryData(routesKey, routesBeforeRefresh)
    })
    const mode = await screen.findByRole('combobox', {name: 'Режим измерения'})
    await waitFor(() => expect(mode).toBeEnabled())
    await user.click(mode)
    await user.click(await screen.findByRole('option', {name: 'Огибающая'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByText('Маршрут сохранён.')).toBeVisible()

    expect(writes().map(({data}) => data)).toEqual([
        expect.objectContaining({
            measureRoute: expect.objectContaining({
                id: 8,
                targetDeviceTypeCode: 21,
                items: expect.arrayContaining([
                    expect.objectContaining({
                        id: 85,
                        measurementConfig: {
                            standard: expect.objectContaining({
                                deviceType: 'STD500',
                                mode: 'Rounded',
                            }),
                        },
                    }),
                ]),
            }),
        }),
    ])
    const methods = requests.map(({method}) => method)
    expect(methods.slice(methods.indexOf(apiMethods.std500RouteSaveRequest) + 1)).toContain(
        apiMethods.getMeasureRoutes,
    )
    expect(methods).not.toContain(apiMethods.previewMeasureRouteDeviceConversion)
    expect(methods).not.toContain(apiMethods.applyMeasureRouteDeviceConversion)
    await user.click(screen.getByRole('link', {name: 'Приём данных'}))
    expect(await screen.findByRole('combobox', {name: 'Анализатор'})).toHaveTextContent('STD-3300')
}, 15_000)

async function addSupport() {
    respondWith((route) => ({
        ...route,
        items: [...route.items, ...serverPreviewResponse(route, [7]).measureRoute.items],
    }))
    await userEvent.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    await userEvent.clear(screen.getByRole('spinbutton', {name: 'Номер опоры'}))
    await userEvent.type(screen.getByRole('spinbutton', {name: 'Номер опоры'}), '7')
    await userEvent.click(screen.getByRole('button', {name: 'Добавить'}))
    await screen.findByRole('button', {name: 'Опора 7'})
}

test('добавление опоры заполняет пустое название и позволяет сохранить маршрут', async () => {
    setStoredRoutes([{...savedEditorRoute, name: ''}])
    await openStd500()
    await addSupport()
    expect(screen.queryByText('Укажите название маршрута.')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await screen.findByText('Маршрут сохранён.')
    expect(writes()).toHaveLength(1)
    expect((writes()[0]!.data as {measureRoute: {name: string}}).measureRoute.name).toBe(
        '1234 -Насос',
    )
})

test('сохраняет изменённое определение и выбранную временную функцию по карте ID', async () => {
    const router = await openStd500()
    await addSupport()
    const support = screen.getByRole('button', {name: 'Опора 7'})
    await userEvent.click(
        within(support.closest('[data-slot="collapsible"]')!).getByRole('button', {
            name: 'Раскрыть Горизонтальное',
        }),
    )
    await userEvent.click(screen.getByRole('button', {name: /· №-1$/}))
    await waitFor(() =>
        expect(screen.getByRole('button', {name: /· №-1$/})).toHaveAttribute(
            'aria-current',
            'true',
        ),
    )
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await screen.findByText('Маршрут сохранён.')
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('205'),
    )
    expect(screen.getByRole('button', {name: /· №205$/})).toHaveAttribute('aria-current', 'true')
    expect(writes()).toHaveLength(1)
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await router.navigate('/routes?node=unit%3A12&route=8&function=205')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
        requests.every((request) =>
            [
                apiMethods.getList,
                apiMethods.getUnits,
                apiMethods.getDevices,
                apiMethods.getMeasureRoutes,
                apiMethods.getStd500FrontendCapabilities,
                apiMethods.std500RouteEditorMutationRequest,
                apiMethods.std500RouteSaveRequest,
            ].includes(request.method as typeof apiMethods.getList),
        ),
    ).toBe(true)
})

test('сохраняет новый маршрут с обозначением 2, меняет URL и сохраняет выбранную функцию', async () => {
    setStoredRoutes([])
    const router = await openStd500ManualCreation()
    await addFirstSupport()
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled())
    await userEvent.click(screen.getByRole('button', {name: 'Раскрыть Горизонтальное'}))
    await userEvent.click(screen.getByRole('button', {name: /· №-2$/}))
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('99'),
    )
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('204'),
    )
    await waitFor(() =>
        expect(screen.getByRole('button', {name: /· №204$/})).toHaveAttribute(
            'aria-current',
            'true',
        ),
    )
    expect(writes()).toHaveLength(1)
    expect(writes()[0]!.data).toMatchObject({
        measureRoute: {
            id: -1,
            items: expect.arrayContaining([
                expect.objectContaining({
                    measurementConfig: {
                        standard: expect.objectContaining({legacyAggregateIdentity: '2'}),
                    },
                }),
            ]),
        },
    })
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(screen.queryByText('Маршрут ещё не сохранён.')).not.toBeInTheDocument()
})

test('блокирует запись неприменённых полей и сохраняет подтверждённую очистку', async () => {
    setStoredRoutes([
        {
            ...savedEditorRoute,
            items: savedEditorRoute.items.map((item) => ({
                ...item,
                measurementConfig: {
                    standard: {
                        ...item.measurementConfig.standard,
                        legacyAggregateIdentity: 'PUMP-12',
                    },
                },
            })),
        },
    ])
    await openStd500('/routes?node=unit%3A12&route=8&function=85')
    await userEvent.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await userEvent.click(screen.getByRole('option', {name: 'Огибающая'}))
    const save = screen.getByRole('button', {name: 'Сохранить'})
    expect(save).toBeEnabled()
    await userEvent.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    const form = within(screen.getByRole('form', {name: 'Добавить маршрут опоры'}))
    await userEvent.clear(form.getByRole('spinbutton', {name: 'Номер опоры'}))
    expect(save).toBeDisabled()
    await userEvent.click(form.getByRole('button', {name: 'Отмена'}))
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Добавить маршрут опоры'})).toBeEnabled(),
    )
    respondWith((route) => ({...route, items: []}))
    fireEvent.contextMenu(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    await userEvent.click(screen.getByRole('menuitem', {name: 'Очистить маршрут'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled())
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await screen.findByText('Маршрут сохранён.')
    expect(writes()[0]!.data).toMatchObject({measureRoute: {items: []}})
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await act(() => queryClient.refetchQueries({queryKey: queryKeys.routesEditor.list(12, false)}))
    expect(screen.getByRole('button', {name: 'Добавить маршрут опоры'})).toBeEnabled()
    await userEvent.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    await userEvent.click(screen.getByRole('button', {name: 'Добавить'}))
    await waitFor(() =>
        expect(
            requests.filter((row) => row.method === apiMethods.std500RouteEditorMutationRequest),
        ).toHaveLength(2),
    )
    expect(
        requests.filter((row) => row.method === apiMethods.std500RouteEditorMutationRequest)[1]!
            .data,
    ).toMatchObject({mutation: {action: 'add-fulcrum-standard'}})
})

test('при конфликте не отправляет запись и оставляет изменённый черновик', async () => {
    await openStd500()
    await addSupport()
    setStoredRoutes([{...savedEditorRoute, name: 'Изменено другим оператором'}])
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await screen.findByText(/Сохранённая версия маршрута изменилась/)
    expect(writes()).toHaveLength(0)
    expect(screen.getByRole('button', {name: 'Опора 7'})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await userEvent.click(screen.getByRole('button', {name: 'Загрузить сохранённую версию'}))
    await userEvent.click(screen.getByRole('button', {name: 'Загрузить и заменить'}))
    await screen.findByText('Данные обновлены.')
    expect(screen.queryByRole('button', {name: 'Опора 7'})).not.toBeInTheDocument()
})

test('таймаут после создания блокирует повторную запись; чтение находит принятый маршрут', async () => {
    setStoredRoutes([])
    const router = await openStd500ManualCreation()
    await addFirstSupport()
    respondToSave((route) => {
        persistEditorRoute(route)
        throw new Error('timeout')
    })
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await screen.findByText(/Сохранение не подтверждено/)
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await userEvent.click(screen.getByRole('button', {name: 'Загрузить сохранённую версию'}))
    await userEvent.click(screen.getByRole('button', {name: 'Загрузить и заменить'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('99'),
    )
    expect(writes()).toHaveLength(1)
})

test('ожидание ответа блокирует повторный клик и действия редактирования', async () => {
    const router = await openStd500()
    await addSupport()
    const support = screen.getByRole('button', {name: 'Опора 1'})
    await userEvent.click(
        within(support.closest('[data-slot="collapsible"]')!).getByRole('button', {
            name: 'Раскрыть Осевое',
        }),
    )
    let finish!: () => void
    respondToSave(
        (route) =>
            new Promise((resolve) => {
                finish = () => resolve(persistEditorRoute(route))
            }),
    )
    await userEvent.dblClick(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(screen.getByRole('button', {name: 'Добавить маршрут опоры'})).toBeDisabled()
    await userEvent.click(screen.getByRole('button', {name: /· №85$/}))
    await waitFor(() =>
        expect(screen.getByRole('button', {name: /· №85$/})).toHaveAttribute(
            'aria-current',
            'true',
        ),
    )
    finish()
    await screen.findByText('Маршрут сохранён.')
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('85'),
    )
})

test('сбой чтения до записи оставляет новое сохранение доступным для повтора', async () => {
    setStoredRoutes([])
    const router = await openStd500ManualCreation()
    await addFirstSupport()
    vi.spyOn(diezApi, 'request').mockRejectedValueOnce(
        new Error('Не удалось прочитать текущую версию'),
    )
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await screen.findByText('Не удалось прочитать текущую версию')
    expect(writes()).toHaveLength(0)
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('99'),
    )
    expect(writes()).toHaveLength(1)
})
