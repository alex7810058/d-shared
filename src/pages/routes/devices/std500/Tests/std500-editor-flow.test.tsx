import {act, fireEvent, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {apiMethods, queryClient, queryKeys} from '@/shared/api'

import {emptyRouteDeviceRepository} from '../../../api/empty-route-device-repository'
import type {MeasureRoute} from '../../../model/types'
import {
    editStd500,
    hideAnalyzerType,
    openStd500,
    requests,
    respondWith,
    savedEditorRoute,
    setStoredRoutes,
} from '../../../Tests/editor-flow-fixture'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'

const mutations = () =>
    requests.filter((request) => request.method === apiMethods.std500RouteEditorMutationRequest)

const routeWrites = () =>
    requests.filter(({method}) =>
        [
            apiMethods.applyDeleteMeasureRoute,
            apiMethods.std500RouteSaveRequest,
            apiMethods.putMeasureRoute,
        ].some((writeMethod) => method === writeMethod),
    )

test('без ссылки на функцию показывает направления, а параметры открывает по выбору', async () => {
    const user = userEvent.setup()
    await openStd500('/routes?node=unit%3A12&route=8')
    expect(screen.getByRole('button', {name: 'Свернуть Опора 1'})).toHaveAttribute(
        'aria-expanded',
        'true',
    )
    const direction = screen.getByRole('button', {name: 'Раскрыть Горизонтальное'})
    expect(direction).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', {name: /· №81$/})).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', {name: 'Режим измерения'})).not.toBeInTheDocument()
    await user.click(direction)
    const item = screen.getByRole('button', {name: /· №81$/})
    await user.click(item)
    expect(item).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toBeVisible()
})

test('стрелка раскрывает ветку, а выбранная строка задаёт действие верхнего плюса', async () => {
    const user = userEvent.setup()
    await openStd500('/routes?node=unit%3A12&route=8')
    const tree = within(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    const toolbar = within(screen.getByRole('toolbar', {name: 'Действия редактора'}))
    const direction = tree.getByRole('button', {name: 'Горизонтальное'})
    const arrow = tree.getByRole('button', {name: 'Раскрыть Горизонтальное'})

    await user.click(direction)
    expect(direction).toHaveAttribute('aria-current', 'true')
    expect(arrow).toHaveAttribute('aria-expanded', 'false')
    await user.click(arrow)
    expect(direction).toHaveAttribute('aria-current', 'true')
    expect(arrow).toHaveAttribute('aria-expanded', 'true')

    const fulcrum = tree.getByRole('button', {name: 'Опора 1'})
    await user.click(fulcrum)
    expect(fulcrum).toHaveAttribute('aria-current', 'true')
    expect(direction).not.toHaveAttribute('aria-current')
    await user.click(toolbar.getByRole('button', {name: 'Добавить маршрут направления'}))
    const addDirection = within(screen.getByRole('form', {name: 'Добавить маршрут направления'}))
    expect(addDirection.getByRole('spinbutton', {name: 'Номер опоры'})).toHaveValue(1)
    await user.click(addDirection.getByRole('button', {name: 'Отмена'}))

    await user.click(direction)
    await user.click(toolbar.getByRole('button', {name: 'Добавить функцию измерения'}))
    const addFunction = within(screen.getByRole('form', {name: 'Добавить функцию измерения'}))
    expect(addFunction.getByRole('combobox', {name: 'Направление'})).toHaveTextContent(
        'Горизонтальное',
    )
    await user.click(addFunction.getByRole('button', {name: 'Отмена'}))

    const item = tree.getByRole('button', {name: /· №81$/})
    await user.click(item)
    expect(item).toHaveAttribute('aria-current', 'true')
    expect(direction).not.toHaveAttribute('aria-current')
    await user.click(toolbar.getByRole('button', {name: 'Добавить функцию измерения'}))
    const fromItem = within(screen.getByRole('form', {name: 'Добавить функцию измерения'}))
    expect(fromItem.getByRole('combobox', {name: 'Направление'})).toHaveTextContent(
        'Горизонтальное',
    )
})

test('СТД-500 открывает добавление направления и функции из правой панели', async () => {
    const user = userEvent.setup()
    await openStd500('/routes?node=unit%3A12&route=8')
    await user.click(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(screen.getByRole('button', {name: 'Добавить направление'}))
    const form = within(screen.getByRole('form', {name: 'Добавить маршрут направления'}))
    expect(form.getByRole('spinbutton', {name: 'Номер опоры'})).toHaveValue(1)
    await user.click(form.getByRole('button', {name: 'Отмена'}))
    await user.click(screen.getByRole('button', {name: 'Горизонтальное'}))
    expect(screen.queryByRole('button', {name: 'Добавить направление'})).toBeNull()
    await user.click(screen.getByText('Добавить функцию измерения'))
    const add = within(screen.getByRole('form', {name: 'Добавить функцию измерения'}))
    expect(add.getByRole('combobox', {name: 'Направление'})).toHaveTextContent('Горизонтальное')
    expect(add.getByRole('button', {name: 'Добавить'})).toBeVisible()
})

test('сохраняет ввод новой функции при переходе между направлениями', async () => {
    const user = userEvent.setup()
    const router = await openStd500('/routes?node=unit%3A12&route=8')
    await user.click(screen.getByRole('button', {name: 'Горизонтальное'}))
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    await waitFor(() => expect(router.state.location.pathname).toBe('/database'))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    expect(await screen.findByRole('button', {name: 'Горизонтальное'})).toHaveAttribute(
        'aria-current',
        'true',
    )
    await user.click(screen.getByText('Добавить функцию измерения'))
    const form = screen.getByRole('form', {name: 'Добавить функцию измерения'})
    const name = within(form).getByRole('textbox', {name: 'Имя в маршруте'})
    await user.clear(name)
    await user.type(name, 'Черновик')
    await user.click(screen.getByRole('button', {name: 'Вертикальное'}))
    expect(
        screen.queryByRole('dialog', {name: 'Есть несохранённые изменения'}),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('form', {name: 'Добавить функцию измерения'})).not.toBeInTheDocument()
    expect(screen.getByText('Добавить функцию измерения', {selector: 'button'})).toBeDisabled()
    await act(() => router.navigate('/data-import'))
    const warning = await screen.findByRole('dialog', {name: 'Есть несохранённые изменения'})
    await user.click(within(warning).getByRole('button', {name: 'Остаться'}))
    await user.click(screen.getByRole('button', {name: 'Горизонтальное'}))
    expect(
        within(screen.getByRole('form', {name: 'Добавить функцию измерения'})).getByRole(
            'textbox',
            {name: 'Имя в маршруте'},
        ),
    ).toHaveValue('Черновик')
    expect(mutations()).toHaveLength(0)
    expect(routeWrites()).toHaveLength(0)
})

test.each([
    {node: 'Опора 1', group: 'опоры', mutation: {action: 'delete-fulcrum', targetFulcrumNo: 1}},
    {
        node: 'Горизонтальное',
        group: 'направления',
        mutation: {action: 'delete-direction', targetFulcrumNo: 1, targetDirection: 'Horz'},
    },
])(
    'верхняя панель копирует и удаляет маршрут $group без подтверждения',
    async ({node, group, mutation}) => {
        const user = userEvent.setup()
        await openStd500()
        const tree = screen.getByRole('navigation', {name: 'Функции маршрута'})
        const toolbar = within(screen.getByRole('toolbar', {name: 'Действия редактора'}))
        await user.click(within(tree).getByRole('button', {name: node}))
        await user.click(toolbar.getByRole('button', {name: 'Копировать маршрут ' + group}))
        fireEvent.contextMenu(tree)
        expect(screen.getByRole('menuitem', {name: 'Вставить маршрут ' + group})).toBeEnabled()
        await user.keyboard('{Escape}')

        await user.click(toolbar.getByRole('button', {name: 'Удалить маршрут ' + group}))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await waitFor(() => expect(mutations()).toHaveLength(1))
        expect(mutations()[0]!.data).toMatchObject({mutation})
    },
)

test('восстанавливает раскрытие и функцию после возврата из конфигурации', async () => {
    const user = userEvent.setup()
    const router = await openStd500()
    await user.click(screen.getByRole('button', {name: 'Раскрыть Вертикальное'}))
    expect(screen.getByRole('button', {name: 'Свернуть Вертикальное'})).toHaveAttribute(
        'aria-expanded',
        'true',
    )
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    await waitFor(() => expect(router.state.location.pathname).toBe('/database'))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('81'),
    )
    expect(await screen.findByRole('button', {name: 'Свернуть Вертикальное'})).toHaveAttribute(
        'aria-expanded',
        'true',
    )
    await waitFor(() =>
        expect(screen.getByRole('button', {name: /· №81$/})).toHaveAttribute(
            'aria-current',
            'true',
        ),
    )
})

test('поясняет блокировку записи при совпадении функции после смены режима', async () => {
    const user = userEvent.setup()
    await openStd500()
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    const header = screen.getByRole('toolbar', {name: 'Действия маршрута'}).closest('header')!
    const alert = await within(header).findByRole('alert')
    expect(alert).toHaveTextContent('повторяющиеся функции')
    expect(alert).toHaveTextContent('Опора 1, направление «Горизонтальное», режим «Огибающая»')
    const save = within(header).getByRole('button', {name: 'Сохранить'})
    expect(save).toBeDisabled()
    expect(save).toHaveAccessibleDescription(alert.textContent ?? '')
    expect(within(header).getByRole('button', {name: 'Отменить изменения'})).toBeEnabled()
    expect(mutations()).toHaveLength(0)
})

test('параметры выбранной функции доступны сразу, отдельная кнопка редактирования скрыта', async () => {
    await openStd500()
    expect(screen.queryByText(/Сохранить.*записывает маршрут в БД/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Редактировать функцию'})).not.toBeInTheDocument()
    expect(
        screen.queryByRole('button', {name: 'Сохранить параметры функции'}),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toBeEnabled()
})

test.each([17, 18, 19])(
    'предлагает удалить весь СТД-500 вида %s из дерева',
    async (routeTypeId) => {
        const user = userEvent.setup()
        setStoredRoutes([{...savedEditorRoute, routeTypeId}])
        await openStd500('/routes?node=unit%3A12&route=8')

        fireEvent.contextMenu(screen.getByRole('navigation', {name: 'Функции маршрута'}))
        expect(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'})).toBeEnabled()
        await user.keyboard('{Escape}')

        fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
        expect(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'})).toBeEnabled()
        expect(screen.getByRole('menuitem', {name: 'Удалить маршрут опоры'})).toBeVisible()
        await user.keyboard('{Escape}')

        const direction = screen.getByRole('button', {name: 'Горизонтальное'})
        fireEvent.contextMenu(direction)
        expect(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'})).toBeEnabled()
        expect(screen.getByRole('menuitem', {name: 'Удалить маршрут направления'})).toBeVisible()
        await user.keyboard('{Escape}')

        await user.click(screen.getByRole('button', {name: 'Раскрыть Горизонтальное'}))
        fireEvent.contextMenu(screen.getByRole('button', {name: /· №81$/}))
        expect(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'})).toBeEnabled()
        expect(screen.getByRole('menuitem', {name: 'Удалить функцию'})).toBeVisible()
    },
)

test('отмена предпросмотра сохраняет основной маршрут СТД-500', async () => {
    const user = userEvent.setup()
    const router = await openStd500()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))

    const dialog = await screen.findByRole('dialog', {name: 'Удаление маршрута'})
    expect(routeWrites()).toEqual([])
    await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))

    expect(screen.queryByRole('dialog', {name: 'Удаление маршрута'})).not.toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    expect(screen.getByRole('button', {name: /· №81$/})).toBeVisible()
    expect(routeWrites()).toEqual([])
})

test('удаляет выбранный основной маршрут СТД-500 и сохраняет специальный', async () => {
    const user = userEvent.setup()
    setStoredRoutes([
        {...savedEditorRoute, targetDeviceTypeCode: 21},
        {
            ...savedEditorRoute,
            id: 9,
            name: 'Специальный',
            routeTypeId: 18,
            targetDeviceTypeCode: 21,
            items: savedEditorRoute.items.map((item) => ({...item, id: item.id + 100})),
        },
    ])
    const router = await openStd500()
    fireEvent.contextMenu(screen.getByRole('button', {name: /· №81$/}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))

    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    expect(dialog.getByText('Маршрут Основной (№8)')).toBeVisible()
    expect(routeWrites()).toEqual([])
    await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))

    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull(),
    )
    const previewIndex = requests.findIndex(
        ({method}) => method === apiMethods.previewDeleteMeasureRoute,
    )
    expect(requests.slice(previewIndex, previewIndex + 3)).toMatchObject([
        {method: apiMethods.previewDeleteMeasureRoute, data: {uid: 12, measureRouteId: 8}},
        {
            method: apiMethods.applyDeleteMeasureRoute,
            data: {
                uid: 12,
                measureRouteId: 8,
                expectedSourceSemanticSha256: 'D'.repeat(64),
                confirmation: 'DELETE_MEASURE_ROUTE',
            },
        },
        {method: apiMethods.getMeasureRoutes, data: {uid: 12, ids: [8]}},
    ])
    expect(routeWrites()).toHaveLength(1)

    const routeSelector = () => screen.getByRole('combobox', {name: 'Маршрут агрегата'})
    await waitFor(() => expect(routeSelector()).toHaveTextContent('Основной · 0 функц.'))
    await user.click(routeSelector())
    await user.click(await screen.findByRole('option', {name: 'Специальный · 5 функц. · STD-500'}))
    await user.click(await screen.findByRole('button', {name: 'Раскрыть Горизонтальное'}))
    expect(await screen.findByRole('button', {name: /· №181$/})).toBeVisible()
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('9')
})

test.each([
    {typeId: 18, name: 'Специальный'},
    {typeId: 19, name: 'СКЗ'},
])('после удаления оставляет выбранными «$name» и прибор', async ({typeId, name}) => {
    const user = userEvent.setup()
    setStoredRoutes([
        {...savedEditorRoute, routeTypeId: typeId},
        {...savedEditorRoute, id: 9},
        {...savedEditorRoute, id: 10, routeTypeId: typeId === 19 ? 18 : 19},
    ])
    const router = await openStd500(undefined, true, {
        id: '7',
        name: 'СТД-500 стенда',
        model: 'STD500',
        modelId: 10,
        family: 'STD500',
        deviceType: 'STD500',
    })
    const analyzer = 'Выбранный прибор — СТД-500 стенда'
    expect(await screen.findByText(analyzer)).toBeVisible()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))

    await waitFor(() =>
        expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
            `${name} · 0 функц.`,
        ),
    )
    expect(screen.getByText(analyzer)).toBeVisible()
    const params = new URLSearchParams(router.state.location.search)
    expect(params.get('route')).toBeNull()
    expect(params.get('createType')).toBe(String(typeId))
    expect(params.get('function')).toBeNull()
    expect(routeWrites()).toHaveLength(1)
})

test('после удаления открывает единственный оставшийся маршрут того же вида', async () => {
    const user = userEvent.setup()
    setStoredRoutes([
        {...savedEditorRoute, routeTypeId: 18},
        {...savedEditorRoute, id: 9},
        {...savedEditorRoute, id: 10, routeTypeId: 18},
    ])
    const router = await openStd500()
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))

    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('10'),
    )
    expect(screen.getByRole('combobox', {name: 'Маршрут агрегата'})).toHaveTextContent(
        'Специальный',
    )
    expect(routeWrites()).toHaveLength(1)
})

test('удаление маршрута и обновление каталога сохраняют выбор из «Приёма данных»', async () => {
    const user = userEvent.setup()
    await openStd500('/data-import?mode=receive&node=unit%3A12', false)
    const initialSelection = await screen.findByRole('combobox', {name: 'Анализатор'})
    await waitFor(() => expect(initialSelection).toHaveTextContent('STD-500'))
    await user.click(initialSelection)
    await user.click(await screen.findByRole('option', {name: 'STD-3300'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))

    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    expect(screen.getByText('Выбранный прибор — STD-3300')).toBeVisible()

    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
    expect(await screen.findByText('В маршруте пока нет функций.')).toBeVisible()

    hideAnalyzerType(18)
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.applicationAnalyzers}))
    expect(screen.getByText('Выбранный прибор — STD-3300')).toBeVisible()

    await user.click(screen.getByRole('link', {name: 'Приём данных'}))
    const selection = await screen.findByRole('combobox', {name: 'Анализатор'})
    expect(selection).toHaveTextContent('STD-3300')
    await user.click(selection)
    await user.click(await screen.findByRole('option', {name: 'STD-500'}))
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    expect(await screen.findByText('Выбранный прибор — STD-500')).toBeVisible()
})

const std3300Analyzer = {
    id: 'type:18',
    name: 'STD-3300',
    model: 'STD-3300',
    family: 'STD3300',
    deviceTypeCode: 18,
}

test('пересчёт недоступен, когда выбранный анализатор исчезает из каталога', async () => {
    setStoredRoutes([{...savedEditorRoute, targetDeviceTypeCode: 21, items: []}])
    await openStd500('/routes?node=unit%3A12&route=8', false, std3300Analyzer)
    await userEvent.click(
        await screen.findByRole('button', {name: 'Привести маршрут к выбранному прибору'}),
    )
    expect(await screen.findByRole('button', {name: 'Да'})).toBeEnabled()

    hideAnalyzerType(18)
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.applicationAnalyzers}))
    const proceed = await screen.findByRole('button', {name: 'Продолжить'})
    expect(screen.queryByRole('button', {name: 'Да'})).not.toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(proceed)
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    expect(screen.getByText('Выбранный прибор — STD-3300')).toBeVisible()
    expect(routeWrites()).toEqual([])
})

test('временное исчезновение маршрута из списка сохраняет блокировку предпросмотра', async () => {
    setStoredRoutes([{...savedEditorRoute, targetDeviceTypeCode: 21, items: []}])
    let release!: () => void
    const pending = new Promise<void>((resolve) => {
        release = resolve
    })
    const prepare = emptyRouteDeviceRepository.prepare.bind(emptyRouteDeviceRepository)
    vi.spyOn(emptyRouteDeviceRepository, 'prepare').mockImplementationOnce(async (...args) => {
        await pending
        return prepare(...args)
    })
    await openStd500('/routes?node=unit%3A12&route=8', false, std3300Analyzer)
    await userEvent.click(
        await screen.findByRole('button', {name: 'Привести маршрут к выбранному прибору'}),
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Да'}))
    expect(screen.getByRole('button', {name: 'Получаем предпросмотр…'})).toBeDisabled()
    const key = queryKeys.routesEditor.list(12, false)
    const routes = queryClient.getQueryData<MeasureRoute[]>(key)!

    try {
        act(() => {
            queryClient.setQueryData(key, [])
        })
        expect(await screen.findByRole('button', {name: 'Продолжить'})).toBeDisabled()

        act(() => {
            queryClient.setQueryData(key, routes)
        })
        expect(await screen.findByRole('button', {name: 'Получаем предпросмотр…'})).toBeDisabled()

        act(() => {
            queryClient.setQueryData(
                key,
                routes.map((route) => ({
                    ...route,
                    raw: {...route.raw, targetDeviceTypeCode: 18},
                })),
            )
        })
        await screen.findByText(/Основной · 0 функц\. · STD-3300/u)
        expect(screen.getByRole('button', {name: 'Продолжить'})).toBeDisabled()

        act(() => {
            queryClient.setQueryData(key, [])
        })
        expect(await screen.findByRole('button', {name: 'Продолжить'})).toBeDisabled()
    } finally {
        await act(async () => release())
    }

    act(() => {
        queryClient.setQueryData(key, routes)
    })
    expect(await screen.findByRole('button', {name: 'Да'})).toBeEnabled()
    expect(screen.queryByRole('button', {name: 'Сменить прибор маршрута'})).not.toBeInTheDocument()
    expect(routeWrites()).toEqual([])
})

test('контекстное меню опоры добавляет направление, меню направления добавляет функцию', async () => {
    const user = userEvent.setup()
    setStoredRoutes([
        {
            ...savedEditorRoute,
            items: savedEditorRoute.items.filter(
                (item) => item.measurementConfig.standard.direction !== 'Vert',
            ),
        },
    ])
    respondWith((route) => ({
        ...route,
        items: [
            ...route.items,
            ...serverPreviewResponse(route, [1]).measureRoute.items.filter(
                (item) => item.measurementConfig.standard.direction === 'Vert',
            ),
        ],
    }))
    const router = await openStd500()
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Добавить маршрут опоры'})).toBeEnabled(),
    )
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    expect(screen.queryByRole('menuitem', {name: 'Удалить функцию'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', {name: 'Добавить маршрут направления'}))
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await waitFor(() => expect(mutations()).toHaveLength(1))
    expect(mutations()[0]!.data).toMatchObject({
        mutation: {
            action: 'add-direction-standard',
            targetFulcrumNo: 1,
            targetDirection: 'Vert',
            routeKind: 'MAIN',
        },
    })
    const direction = await screen.findByRole('button', {name: 'Вертикальное'})
    await waitFor(() => expect(direction).toHaveAttribute('aria-current', 'true'))
    expect(screen.getByRole('button', {name: 'Свернуть Вертикальное'})).toHaveAttribute(
        'aria-expanded',
        'true',
    )
    const addedFunction = screen.getByRole('button', {name: /· №-3$/})
    expect(addedFunction).toBeVisible()
    expect(screen.getByRole('button', {name: /· №-4$/})).toBeVisible()
    expect(screen.getByText('Выберите функцию')).toBeVisible()
    expect(screen.queryByRole('form', {name: 'Параметры функции СТД-500'})).not.toBeInTheDocument()
    await user.click(addedFunction)
    expect(await screen.findByRole('form', {name: 'Параметры функции СТД-500'})).toHaveTextContent(
        'Вертикальное',
    )
    respondWith((route, mutation) => {
        const existing = savedEditorRoute.items.find((item) => item.id === 85)!
        return {
            ...route,
            items: [
                ...route.items,
                {
                    ...existing,
                    id: -1,
                    measurementConfig: {
                        standard: {
                            ...existing.measurementConfig.standard,
                            mode: 'Rounded',
                            comment: '',
                            displayName: mutation.displayName,
                        },
                    },
                },
            ],
        }
    })
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Осевое'}))
    await user.click(screen.getByRole('menuitem', {name: 'Добавить функцию измерения'}))
    const form = screen.getByRole('form', {name: 'Добавить функцию измерения'})
    expect(within(form).getByRole('textbox', {name: 'Комментарий'})).toHaveValue('')
    await user.click(within(form).getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    expect(within(form).getByRole('textbox', {name: 'Имя в анализаторе'})).toHaveValue(
        'Огиб 12.5кГц',
    )
    const displayName = within(form).getByRole('textbox', {name: 'Имя в маршруте'})
    expect(displayName).toHaveValue('Си1000о12.5')
    await user.clear(displayName)
    await user.type(displayName, 'Пуск под нагрузкой')
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await waitFor(() => expect(mutations()).toHaveLength(2))
    expect(mutations()[1]!.data).toMatchObject({
        mutation: {
            action: 'add-function',
            targetFulcrumNo: 1,
            targetDirection: 'Axial',
            mode: 'Rounded',
            displayName: 'Пуск под нагрузкой',
        },
    })
    await waitFor(
        () =>
            expect(screen.getByRole('button', {name: 'Пуск под нагрузкой · №-1'})).toHaveAttribute(
                'aria-current',
                'true',
            ),
        {timeout: 5000},
    )
    expect(new URLSearchParams(router.state.location.search).get('function')).toBe('-1')
    expect(screen.getByRole('button', {name: 'Свернуть Осевое'})).toHaveAttribute(
        'aria-expanded',
        'true',
    )
    expect(screen.getByRole('form', {name: 'Параметры функции СТД-500'})).toHaveTextContent(
        'Осевое',
    )
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('')
}, 15000)

test('добавляет опору из корневого меню, выбирает серверный временный ID и удаляет функцию', async () => {
    const user = userEvent.setup()
    const router = await openStd500()
    respondWith((route, mutation) =>
        mutation.action === 'add-fulcrum-standard'
            ? {
                  ...route,
                  items: [...route.items, ...serverPreviewResponse(route, [7]).measureRoute.items],
              }
            : {...route, items: route.items.filter((item) => item.id !== mutation.targetItemId)},
    )
    fireEvent.contextMenu(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить маршрут опоры'}))
    const number = screen.getByRole('spinbutton', {name: 'Номер опоры'})
    await user.clear(number)
    await user.type(number, '7')
    expect(number).toHaveValue(7)
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    const support = await screen.findByRole('button', {name: 'Опора 7'})
    await waitFor(() => expect(support).toHaveAttribute('aria-current', 'true'))
    expect(new URLSearchParams(router.state.location.search).get('function')).toBeNull()
    await user.click(
        within(support.closest('[data-slot="collapsible"]')!).getByRole('button', {
            name: 'Раскрыть Горизонтальное',
        }),
    )
    const selected = screen.getByRole('button', {name: /Си1000п · №-1$/})
    fireEvent.contextMenu(selected)
    await user.click(screen.getByRole('menuitem', {name: 'Удалить функцию'}))
    expect(screen.queryByRole('dialog', {name: 'Удалить функцию?'})).not.toBeInTheDocument()
    await waitFor(() =>
        expect(screen.queryByRole('button', {name: /· №-1$/})).not.toBeInTheDocument(),
    )
    expect(mutations()[1]!.data).toMatchObject({
        mutation: {action: 'delete-item', targetItemId: 86},
    })
    expect(screen.getAllByText('Предупреждение: Проверено сервером').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    expect(
        requests.every((request) =>
            [
                apiMethods.getList,
                apiMethods.getUnits,
                apiMethods.getDevices,
                apiMethods.getMeasureRoutes,
                apiMethods.getStd500FrontendCapabilities,
                apiMethods.std500RouteEditorMutationRequest,
            ].includes(request.method as typeof apiMethods.getList),
        ),
    ).toBe(true)
})

test('меняет режим в дереве сразу и отменяет без запроса на сервер', async () => {
    const user = userEvent.setup()
    await openStd500()
    await editStd500()
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    expect(screen.getByRole('button', {name: 'Си1000о12.5 · №81'})).toBeVisible()
    expect(mutations()).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
    expect(screen.getByRole('button', {name: 'Си1000п · №81'})).toBeVisible()
})

test('после отмены добавления временной функции восстанавливает выбор сохранённого определения', async () => {
    const user = userEvent.setup()
    const router = await openStd500()
    respondWith((route) => ({
        ...route,
        items: [...route.items, ...serverPreviewResponse(route, [7]).measureRoute.items],
    }))
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    const number = screen.getByRole('spinbutton', {name: 'Номер опоры'})
    await user.clear(number)
    await user.type(number, '7')
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Опора 7'})).toHaveAttribute(
            'aria-current',
            'true',
        ),
    )
    await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('function')).toBe('81'),
    )
    expect(screen.getByRole('button', {name: /· №81$/})).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('form', {name: 'Параметры функции СТД-500'})).toBeVisible()
})

test('при записи СТД-500 включает прежние функции без флажка в редакторе', async () => {
    const user = userEvent.setup()
    setStoredRoutes([
        {
            ...savedEditorRoute,
            items: savedEditorRoute.items.map((item) =>
                item.id === 85 || item.id === 81 ? {...item, enabled: false} : item,
            ),
        },
    ])
    await openStd500('/routes?node=unit%3A12&route=8&function=85')
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    expect(
        screen.queryByRole('checkbox', {name: 'Функция включена в маршрут'}),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect((await screen.findAllByText('Маршрут сохранён.')).length).toBeGreaterThan(0)
    const write = requests.find((request) => request.method === apiMethods.std500RouteSaveRequest)
    expect(write?.data).toMatchObject({
        measureRoute: {
            items: expect.arrayContaining([
                expect.objectContaining({
                    id: 85,
                    enabled: true,
                    tagAddr: 'STD500 F01 Axial Rounded',
                    measurementConfig: {
                        standard: expect.objectContaining({direction: 'Axial', mode: 'Rounded'}),
                    },
                }),
                expect.objectContaining({id: 81, enabled: true}),
            ]),
        },
    })
    expect(screen.queryByText('выключена')).not.toBeInTheDocument()
})

test('удаляет направление и опору без подтверждения, позволяет восстановить пустой маршрут', async () => {
    const user = userEvent.setup()
    await openStd500()
    respondWith((route, mutation) => ({
        ...route,
        items:
            mutation.action === 'delete-direction'
                ? route.items.filter(
                      (item) =>
                          item.measurementConfig.standard.direction !== mutation.targetDirection,
                  )
                : mutation.action === 'delete-fulcrum'
                  ? []
                  : serverPreviewResponse(route, [mutation.targetFulcrumNo!]).measureRoute.items,
    }))
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Горизонтальное'}))
    await user.click(screen.getByRole('menuitem', {name: 'Удалить маршрут направления'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() =>
        expect(screen.queryByRole('button', {name: 'Горизонтальное'})).not.toBeInTheDocument(),
    )
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(screen.getByRole('menuitem', {name: 'Удалить маршрут опоры'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await screen.findByText('В маршруте пока нет функций.')
    await user.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    await user.clear(screen.getByRole('spinbutton', {name: 'Номер опоры'}))
    await user.type(screen.getByRole('spinbutton', {name: 'Номер опоры'}), '2')
    await user.click(screen.getByRole('button', {name: 'Добавить'}))
    expect(await screen.findByRole('button', {name: 'Опора 2'})).toBeVisible()
    expect(
        mutations().map(
            (request) => (request.data as {mutation: {action: string}}).mutation.action,
        ),
    ).toEqual(['delete-direction', 'delete-fulcrum', 'add-fulcrum-standard'])
})

test('позволяет вручную настроить огибающую в СКЗ и сохранит выбранный вид', async () => {
    const user = userEvent.setup()
    setStoredRoutes([
        {
            ...savedEditorRoute,
            routeTypeId: 19,
            items: savedEditorRoute.items.filter(
                (item) => item.measurementConfig.standard.mode === 'Ordinary',
            ),
        },
    ])
    await openStd500()
    const mode = screen.getByRole('combobox', {name: 'Режим измерения'})
    await user.click(mode)
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))

    await waitFor(() =>
        expect(
            requests.find((request) => request.method === apiMethods.std500RouteSaveRequest)?.data,
        ).toMatchObject({
            measureRoute: {
                routeTypeId: 19,
                items: expect.arrayContaining([
                    expect.objectContaining({
                        id: 81,
                        measurementConfig: {
                            standard: expect.objectContaining({
                                mode: 'Rounded',
                                legacyModeField: 2,
                                comment: 'Сформировано сервером',
                            }),
                        },
                    }),
                ]),
            },
        }),
    )
    expect((await screen.findAllByText('Маршрут сохранён.')).length).toBeGreaterThan(0)
})

test.each([
    [18, 'SPECIAL'],
    [19, 'RMS'],
] as const)(
    'не записывает пустой результат очистки маршрута %s',
    async (routeTypeId, routeKind) => {
        setStoredRoutes([{...savedEditorRoute, routeTypeId}])
        respondWith((route) => ({...route, items: []}))
        await openStd500()
        fireEvent.contextMenu(screen.getByRole('navigation', {name: 'Функции маршрута'}))
        await userEvent.click(screen.getByRole('menuitem', {name: 'Очистить маршрут'}))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

        const toolbar = screen.getByRole('toolbar', {name: 'Действия маршрута'})
        const alert = await within(toolbar.closest('header')!).findByRole('alert')
        expect(alert).toHaveTextContent('Удаление пустого маршрута')
        expect(within(toolbar).getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        expect(mutations()[0]!.data).toMatchObject({mutation: {action: 'clear', routeKind}})
        expect(
            requests.some((request) => request.method === apiMethods.std500RouteSaveRequest),
        ).toBe(false)
    },
)

test('объясняет, что API не поддерживает вид сохранённого маршрута СТД-500', async () => {
    setStoredRoutes([{...savedEditorRoute, routeTypeId: 20}])
    await openStd500(undefined, false)
    expect(await screen.findByText('Этот вид маршрута пока недоступен для СТД-500.')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Стандартный маршрут'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(mutations()).toHaveLength(0)
})

test.each([
    ['Специальный', 18, 'toolbar'],
    ['СКЗ', 19, 'context'],
] as const)(
    'последняя функция СТД-500 вида «%s» удаляет сохранённое определение через D1',
    async (kind, routeTypeId, entry) => {
        setStoredRoutes([{...savedEditorRoute, routeTypeId, items: [savedEditorRoute.items[0]!]}])
        const router = await openStd500()
        const user = userEvent.setup()
        if (entry === 'context') {
            fireEvent.contextMenu(screen.getByRole('button', {name: /· №81$/}))
            await user.click(await screen.findByRole('menuitem', {name: 'Удалить функцию'}))
        } else {
            await user.click(screen.getByRole('button', {name: 'Удалить функцию'}))
        }
        const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
        expect(dialog.getByText(kind)).toBeVisible()
        expect(dialog.getByText('Функции: 1')).toBeVisible()
        expect(
            requests.filter(({method}) => method === apiMethods.applyDeleteMeasureRoute),
        ).toHaveLength(0)
        await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
        await waitFor(() =>
            expect(new URLSearchParams(router.state.location.search).has('route')).toBe(false),
        )
        expect(
            requests.filter(({method}) => method === apiMethods.applyDeleteMeasureRoute),
        ).toEqual([
            expect.objectContaining({
                data: {
                    uid: 12,
                    measureRouteId: 8,
                    expectedSourceSemanticSha256: 'D'.repeat(64),
                    confirmation: 'DELETE_MEASURE_ROUTE',
                },
            }),
        ])
        const search = new URLSearchParams(router.state.location.search)
        expect(search.get('action')).toBe('create')
        expect(search.get('createType')).toBe(String(routeTypeId))
        expect(mutations()).toEqual([])
        expect(requests.filter(({method}) => method === apiMethods.std500RouteSaveRequest)).toEqual(
            [],
        )
    },
)

test('последняя функция основного СТД-500 оставляет пустой сохранённый заголовок', async () => {
    setStoredRoutes([{...savedEditorRoute, items: [savedEditorRoute.items[0]!]}])
    respondWith((route) => ({...route, items: []}))
    const router = await openStd500()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Удалить функцию'}))
    expect(screen.queryByRole('dialog', {name: 'Удалить функцию?'})).not.toBeInTheDocument()
    await screen.findByText('В маршруте пока нет функций.')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect((await screen.findAllByText('Маршрут сохранён.')).length).toBeGreaterThan(0)
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    expect(
        requests.filter(({method}) => method === apiMethods.applyDeleteMeasureRoute),
    ).toHaveLength(0)
    expect(mutations()).toEqual([
        expect.objectContaining({
            data: expect.objectContaining({
                mutation: {action: 'delete-item', targetItemId: 81, routeKind: 'MAIN'},
            }),
        }),
    ])
    expect(requests.filter(({method}) => method === apiMethods.std500RouteSaveRequest)).toEqual([
        expect.objectContaining({
            data: expect.objectContaining({
                measureRoute: expect.objectContaining({id: 8, items: []}),
            }),
        }),
    ])
})
