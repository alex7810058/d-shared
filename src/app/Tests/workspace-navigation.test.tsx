import {act, fireEvent, render, screen, within, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {afterEach, expect, onTestFinished, test, vi} from 'vitest'

import type {Catalog, CatalogCategory, CatalogItem, CatalogItemBase} from '@/entities/catalog'
import {useSessionStore} from '@/entities/session'
import {catalogsRepository} from '@/features/catalog-tree/api/catalogs-repository'
import {equipmentRepository} from '@/features/equipment-tree/api/equipment-repository'
import {standardsRepository} from '@/features/equipment-tree/api/standards-repository'
import {apiIfaces, apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'
import {getUnitList} from '@/shared/api/unit-list'

import {AppProviders} from '../providers'
import {routes} from '../router'

const routers: ReturnType<typeof createMemoryRouter>[] = []

vi.mock('@/shared/api/unit-list', () => ({
    getUnitList: vi.fn<() => Promise<unknown[]>>(async () => {
        const {unitFixture} =
            await import('@/features/equipment-tree/api/Tests/__fixtures__/equipment')
        return [{...unitFixture, id: 2, placement_id: 1, name: 'Насос', unitid: 'Насос'}]
    }),
}))

vi.mock('@/features/equipment-tree/api/equipment-repository', () => ({
    equipmentRepository: {
        getPlacements: vi.fn<typeof equipmentRepository.getPlacements>().mockResolvedValue([
            {
                id: 'placement:1',
                sourceId: '1',
                name: 'Завод',
                parentId: null,
                kind: 'placement',
                order: 0,
            },
        ]),
        getUnits: vi.fn<typeof equipmentRepository.getUnits>().mockResolvedValue([
            {
                id: 'unit:2',
                sourceId: '2',
                name: 'Насос',
                parentId: 'placement:1',
                kind: 'unit',
                order: 0,
            },
        ]),
    },
}))
vi.mock('@/features/equipment-tree/api/standards-repository', () => ({
    standardsRepository: {
        getRecords: vi
            .fn<typeof standardsRepository.getRecords>()
            .mockResolvedValue({records: [], partial: false}),
    },
}))

vi.mock('@/pages/data-import/api/data-import-repository', () => ({
    dataImportRepository: {getDevices: async () => []},
}))

vi.mock('@/features/catalog-tree/api/catalogs-repository', () => ({
    catalogsRepository: {
        getCatalogs: vi.fn<typeof catalogsRepository.getCatalogs>().mockResolvedValue([]),
        getCategories: vi.fn<typeof catalogsRepository.getCategories>().mockResolvedValue([]),
        getItemsByCatalogs: vi
            .fn<typeof catalogsRepository.getItemsByCatalogs>()
            .mockResolvedValue([]),
        getItemBases: vi.fn<typeof catalogsRepository.getItemBases>().mockResolvedValue([]),
    },
}))

function openWorkspace(path = '/', state?: unknown) {
    useSessionStore.getState().setSession({
        user: {id: 7, login: 'operator', name: 'Оператор'},
        token: 'test-token',
    })
    const router = createMemoryRouter(routes, {
        initialEntries: [
            {
                pathname: path.split('?')[0],
                search: path.includes('?') ? '?' + path.split('?')[1] : '',
                state,
            },
        ],
    })
    routers.push(router)
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
    return router
}

afterEach(() => {
    for (const router of routers.splice(0)) router.dispose()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
    vi.clearAllMocks()
    localStorage.clear()
})

test('старый адрес измерений открывает главную без отдельного пункта меню', async () => {
    const router = openWorkspace('/measurements')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    const navigation = screen.getByRole('navigation', {name: 'Основная навигация'})
    expect(within(navigation).queryByRole('link', {name: 'Измерения'})).not.toBeInTheDocument()
    expect(within(navigation).getByRole('link', {name: 'Главная'})).toBeVisible()
})

test('разделитель дерева доступен в широкой раскладке', async () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = (media) =>
        Object.assign(new EventTarget(), {
            media,
            matches: true,
            onchange: null,
            addListener() {},
            removeListener() {},
        })
    try {
        openWorkspace('/trends')
        expect(
            await screen.findByRole('separator', {name: 'Ширина дерева оборудования'}),
        ).toHaveAttribute('tabindex', '0')
        expect(screen.getByRole('complementary', {name: 'Дерево оборудования'})).toBeVisible()
        expect(screen.getByRole('main')).toBeVisible()
    } finally {
        window.matchMedia = originalMatchMedia
    }
})

test('дерево показывает агрегат с неполной конфигурацией блока', async () => {
    const {unitFixture} = await import('@/features/equipment-tree/api/Tests/__fixtures__/equipment')
    vi.mocked(getUnitList).mockResolvedValueOnce([
        {
            ...unitFixture,
            id: 2,
            placement_id: 1,
            name: 'Насос',
            unitid: 'Насос',
            blocks: [{id: 'b1', first_fulcrum: '1'}],
        },
    ])
    openWorkspace('/trends?node=unit%3A2')
    expect(await screen.findByRole('button', {name: 'Насос - Насос'})).toBeVisible()
})

test('последний раздел и выбранный узел сохраняются для пользователя', async () => {
    openWorkspace('/trends?node=unit%3A2')
    expect(await screen.findByRole('button', {name: 'Насос - Насос'})).toBeVisible()
    await waitFor(() =>
        expect(localStorage.getItem('diez.workspace.7')).toBe('/trends?node=unit%3A2'),
    )
})

test('при восстановлении отсутствующего узла остаётся раздел и показывается сообщение', async () => {
    const router = openWorkspace('/trends?node=unit%3A999', {restoringWorkspace: true})
    expect(await screen.findByText('Сохранённый объект не найден или недоступен.')).toBeVisible()
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(router.state.location.pathname).toBe('/trends')
})

test('восстановленный узел прокручивается в видимую область дерева', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    openWorkspace('/trends?node=unit%3A2', {restoringWorkspace: true})
    expect(await screen.findByRole('button', {name: 'Насос - Насос'})).toBeVisible()
    await waitFor(() => expect(scroll).toHaveBeenCalled())
})

test('ошибка загрузки дерева не стирает сохранённый выбор', async () => {
    vi.mocked(equipmentRepository.getPlacements).mockRejectedValueOnce(new Error('Нет связи'))
    const router = openWorkspace('/trends?node=unit%3A2', {restoringWorkspace: true})
    expect(await screen.findByText('Не удалось загрузить оборудование.')).toBeVisible()
    expect(router.state.location.search).toBe('?node=unit%3A2')
    expect(localStorage.getItem('diez.workspace.7')).toBe('/trends?node=unit%3A2')
    await userEvent.setup().click(screen.getByRole('button', {name: 'Повторить загрузку'}))
    expect(await screen.findByRole('button', {name: 'Насос - Насос'})).toBeVisible()
    expect(router.state.location.search).toBe('?node=unit%3A2')
})

test('главная показывает навигацию и место под дерево без моковых узлов', async () => {
    openWorkspace()
    expect(await screen.findByRole('heading', {name: 'Главная', level: 1})).toBeVisible()
    expect(screen.getByRole('complementary', {name: 'Дерево оборудования'})).toBeVisible()
    expect(screen.getByRole('link', {name: 'Главная'})).toHaveAttribute('aria-current', 'page')
})

test('основная навигация показывает согласованный порядок разделов', async () => {
    openWorkspace()
    const navigation = await screen.findByRole('navigation', {name: 'Основная навигация'})
    expect(
        within(navigation)
            .getAllByRole('link')
            .map((link) => link.textContent),
    ).toEqual([
        'Главная',
        'Приём данных',
        'Маршруты',
        'Прогнозы',
        'Наряды',
        'Рабочая база',
        'Отчёты',
        'Справочники',
        'Операции',
        'Настройки',
    ])
    await userEvent.setup().click(within(navigation).getByRole('link', {name: 'Наряды'}))
    expect(await screen.findByRole('heading', {name: 'Наряды', level: 1})).toBeVisible()
})

test('операции открывают акустики выбранного агрегата и позволяют перейти к расчётам', async () => {
    const user = userEvent.setup()
    openWorkspace('/operations?node=unit%3A2')
    expect(await screen.findByRole('tab', {name: 'Акустики'})).toHaveAttribute(
        'aria-selected',
        'true',
    )
    expect(screen.getByRole('heading', {name: 'Операции', level: 1})).toBeVisible()
    expect(screen.getByRole('tab', {name: 'Обработчики'})).toBeVisible()
    for (const title of ['Импорт', 'Экспорт']) {
        expect(screen.getByRole('button', {name: title})).toBeDisabled()
    }
    await user.click(screen.getByRole('tab', {name: 'Расчеты'}))
    expect(screen.getByRole('tabpanel', {name: 'Расчеты'})).toBeVisible()
})

test('меню пользователя в навигации выполняет выход с учётом защиты несохранённых правок', async () => {
    const user = userEvent.setup()
    openWorkspace()
    const navigation = await screen.findByRole('navigation', {name: 'Основная навигация'})
    const account = within(navigation).getByRole('button', {name: 'Оператор'})
    expect(account).toHaveTextContent('О')
    await user.click(account)
    expect(await screen.findByText('Оператор')).toBeVisible()
    const preventLogout = (event: Event) => event.preventDefault()
    window.addEventListener('diez-before-logout', preventLogout)
    await user.click(screen.getByRole('button', {name: 'Выйти'}))
    expect(useSessionStore.getState().user?.name).toBe('Оператор')
    window.removeEventListener('diez-before-logout', preventLogout)
    await user.click(screen.getByRole('button', {name: 'Выйти'}))
    expect(await screen.findByRole('button', {name: 'Войти'})).toBeVisible()
})

test('все разделы открываются из меню, история возвращает главную', async () => {
    const user = userEvent.setup()
    const router = openWorkspace()
    const navigation = await screen.findByRole('navigation', {name: 'Основная навигация'})
    const links = within(navigation).getAllByRole('link')
    expect(links).toHaveLength(10)

    for (const link of links.slice(1)) {
        await user.click(link)
        expect(
            await screen.findByRole('heading', {
                name: link.textContent ?? '',
                level: 1,
            }),
        ).toBeVisible()
        expect(link).toHaveAttribute('aria-current', 'page')
        expect(screen.queryAllByRole('complementary', {name: 'Дерево оборудования'})).toHaveLength(
            link.textContent === 'Справочники' ||
                link.textContent === 'Настройки' ||
                link.textContent === 'Отчёты'
                ? 0
                : 1,
        )
    }

    await router.navigate(-10)
    expect(await screen.findByRole('heading', {name: 'Главная', level: 1})).toBeVisible()
})

test('настройки скрывают дерево и сохраняют выбор и поиск при возврате', async () => {
    const user = userEvent.setup()
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method !== apiMethods.getPrognosisSettings) return parse([])
        return parse({minPrb: 0.7, maxStrength: 4, maxDepth: 30, maxInterval: 90})
    })
    const router = openWorkspace('/trends?q=Насос&node=unit%3A2')
    const tree = {name: 'Дерево оборудования'}
    expect(await screen.findByRole('button', {name: 'Насос - Насос'})).toBeVisible()
    const settings = screen.getByRole('link', {name: 'Настройки'})
    await user.click(settings)
    expect(await screen.findByRole('heading', {name: 'Настройки', level: 1})).toBeVisible()
    expect(scroll.mock.contexts).toContain(settings)
    expect(screen.queryByText('Насос - Насос')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary', tree)).not.toBeInTheDocument()
    expect(
        screen.queryByRole('separator', {name: 'Ширина дерева оборудования'}),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Схема агрегата')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Параметры'})).not.toBeInTheDocument()
    expect(request.mock.calls.some(([cmd]) => cmd.iface === apiIfaces.unitPicture)).toBe(false)
    expect(queryClient.getQueryState(queryKeys.home.aggregateScheme(2))).toBeUndefined()
    await user.click(screen.getByRole('link', {name: 'Прогнозы'}))
    expect(await screen.findByRole('complementary', tree)).toBeVisible()
    expect(screen.getByRole('textbox', {name: 'Поиск оборудования'})).toHaveValue('Насос')
    expect(screen.getByRole('button', {name: 'Насос - Насос'})).toHaveAttribute(
        'aria-current',
        'true',
    )
    expect(router.state.location.search).toContain('node=unit%3A2')
})

test('настройки загружают профиль при входе, «О программе» сохраняет черновик, отмена оставляет вкладку', async () => {
    const user = userEvent.setup()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method !== apiMethods.getPrognosisSettings) return parse([])
        return parse({minPrb: 0.7, maxStrength: 4, maxDepth: 47, maxInterval: 90})
    })
    const profileCalls = () =>
        request.mock.calls.filter(([cmd]) => cmd.method === apiMethods.getPrognosisSettings)
    openWorkspace('/settings')
    expect(await screen.findByRole('heading', {name: 'Настройки', level: 1})).toBeVisible()
    await waitFor(() => expect(profileCalls()).toHaveLength(1))
    expect(screen.queryByText('Агрегат не выбран')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Общие',
        'Вид',
        'Конфигурация',
        'Дополнения',
    ])
    expect(screen.getByRole('tabpanel', {name: 'Общие'})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Выйти'})).toBeEnabled()
    await user.click(screen.getByRole('tab', {name: 'Конфигурация'}))
    const depth = await screen.findByLabelText('Глубина истории')
    await waitFor(() => expect(depth).toHaveValue('47'))
    await user.clear(depth)
    await user.type(depth, '72')
    const about = screen.getByRole('button', {name: 'О программе'})
    await user.click(about)
    expect(screen.getByRole('dialog', {name: 'О программе'})).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'ОК'}))
    await waitFor(() => expect(about).toHaveFocus())
    expect(screen.getByLabelText('Глубина истории')).toHaveValue('72')
    expect(profileCalls()).toHaveLength(1)
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('tabpanel', {name: 'Конфигурация'})).toBeVisible()
    expect(screen.getByLabelText('Глубина истории')).toHaveValue('47')
})

test('прямая ссылка восстанавливает раздел и активный пункт', async () => {
    openWorkspace('/forecasts')
    expect(await screen.findByRole('heading', {name: 'Прогнозы', level: 1})).toBeVisible()
    expect(screen.getByRole('link', {name: 'Прогнозы'})).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', {name: 'Главная'})).not.toHaveAttribute('aria-current')
})

test('прямая ссылка без сессии возвращает на вход', async () => {
    const router = createMemoryRouter(routes, {initialEntries: ['/trends']})
    routers.push(router)
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
    expect(await screen.findByRole('button', {name: 'Войти'})).toBeVisible()
    expect(router.state.location.pathname).toBe('/login')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})

test('выбор, поиск и раскрытие дерева сохраняются между разделами без повторной загрузки', async () => {
    const user = userEvent.setup()
    const router = openWorkspace('/?q=Насос&node=unit%3A2&pageOnly=1')
    expect(await screen.findByRole('heading', {name: 'Насос - Насос'})).toBeVisible()
    const sidebar = screen.getByRole('complementary', {name: 'Дерево оборудования'})
    await user.click(screen.getByRole('link', {name: 'Прогнозы'}))
    expect(await screen.findByRole('heading', {name: 'Прогнозы', level: 1})).toBeVisible()
    expect(screen.getByRole('complementary', {name: 'Дерево оборудования'})).toBe(sidebar)
    expect(screen.getByRole('textbox', {name: 'Поиск оборудования'})).toHaveValue('Насос')
    expect(screen.getByRole('button', {name: 'Насос - Насос'})).toHaveAttribute(
        'aria-current',
        'true',
    )
    expect(screen.getByRole('button', {name: 'Свернуть Завод'})).toBeVisible()
    expect(new URLSearchParams(router.state.location.search).has('pageOnly')).toBe(false)
    await user.click(screen.getByRole('link', {name: 'Главная'}))
    expect(await screen.findByRole('heading', {name: 'Насос - Насос'})).toBeVisible()
    expect(getUnitList).toHaveBeenCalledTimes(1)
    await router.navigate(-1)
    expect(await screen.findByRole('heading', {name: 'Прогнозы', level: 1})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Насос - Насос'})).toHaveAttribute(
        'aria-current',
        'true',
    )
})

test('отчёты скрывают дерево и сохраняют агрегат и поиск при возврате', async () => {
    const user = userEvent.setup()
    openWorkspace('/forecasts?q=Насос&node=unit%3A2')
    const unit = {name: 'Насос - Насос'}
    expect(await screen.findByRole('button', unit)).toHaveAttribute('aria-current', 'true')
    await user.click(screen.getByRole('link', {name: 'Отчёты'}))
    expect(await screen.findByRole('heading', unit)).toBeVisible()
    expect(
        screen.queryByRole('complementary', {name: 'Дерево оборудования'}),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', {name: 'Поиск оборудования'})).not.toBeInTheDocument()
    expect(
        screen.queryByRole('separator', {name: 'Ширина дерева оборудования'}),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', {name: 'Прогнозы'}))
    expect(await screen.findByRole('button', unit)).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('textbox', {name: 'Поиск оборудования'})).toHaveValue('Насос')
})

test('прямая ссылка на отчёты скрывает дерево даже с параметром эталонов', async () => {
    const user = userEvent.setup()
    const router = openWorkspace('/reports/?tree=standards')
    expect(await screen.findByRole('heading', {name: 'Отчёты', level: 1})).toBeVisible()
    expect(screen.queryByRole('region', {name: 'Дерево агрегатов'})).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', {name: 'Эталоны'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', {name: 'Маршруты'}))
    expect(await screen.findByRole('heading', {name: 'Маршруты', level: 1})).toBeVisible()
    expect(await screen.findByRole('region', {name: 'Дерево агрегатов'})).toBeVisible()
    expect(router.state.location.search).toBe('?tree=standards')
    expect(screen.queryByRole('tab', {name: 'Эталоны'})).not.toBeInTheDocument()
    expect(standardsRepository.getRecords).not.toHaveBeenCalled()
})

test('справочники занимают рабочую область без дерева оборудования', async () => {
    const user = userEvent.setup()
    openWorkspace('/forecasts')
    expect(await screen.findByRole('complementary', {name: 'Дерево оборудования'})).toBeVisible()

    await user.click(screen.getByRole('link', {name: 'Справочники'}))
    expect(await screen.findByRole('heading', {name: 'Справочники', level: 1})).toBeVisible()
    expect(
        screen.queryByRole('complementary', {name: 'Дерево оборудования'}),
    ).not.toBeInTheDocument()
    expect(
        screen.queryByRole('separator', {name: 'Ширина дерева оборудования'}),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', {name: 'Дерево справочника'})).toBeVisible()

    await user.click(screen.getByRole('link', {name: 'Прогнозы'}))
    expect(await screen.findByRole('complementary', {name: 'Дерево оборудования'})).toBeVisible()
})

test('выбранный агрегат сохраняется при выборе записи справочника и возврате', async () => {
    const user = userEvent.setup()
    const router = openWorkspace('/?node=unit%3A2')
    expect(await screen.findByRole('button', {name: 'Насос - Насос'})).toBeVisible()
    await user.click(screen.getByRole('link', {name: 'Справочники'}))
    await screen.findByRole('heading', {name: 'Справочники', level: 1})
    await act(async () => {
        await router.navigate('/catalogs?node=catalog-item-1')
    })
    await user.click(screen.getByRole('link', {name: 'Главная'}))
    expect(await screen.findByRole('button', {name: 'Насос - Насос'})).toHaveAttribute(
        'aria-current',
        'true',
    )
})

test('прямая ссылка на справочники с завершающим слешем скрывает дерево оборудования', async () => {
    openWorkspace('/catalogs/')
    expect(await screen.findByRole('heading', {name: 'Справочники', level: 1})).toBeVisible()
    expect(screen.queryByRole('complementary', {name: 'Дерево оборудования'})).toBeNull()
})

test('отсутствующий каталог не оставляет дерево в состоянии загрузки', async () => {
    openWorkspace('/catalogs')
    expect(await screen.findByText('Справочник пуст.')).toBeVisible()
    expect(screen.queryByText('Загрузка справочника…')).not.toBeInTheDocument()
})

test.each<[string, string, boolean, boolean]>([
    ['при первом входе', '/catalogs', false, false],
    ['при входе с сохранённым выбором', '/catalogs', true, false],
    ['при смене вкладки', '/catalogs?tab=repair-works', true, false],
    ['при восстановлении рабочего раздела', '/catalogs?node=999', false, true],
])('справочник показывает обычное состояние %s', async (_, path, hasSavedNode, restored) => {
    if (hasSavedNode) localStorage.setItem('diez.catalogs.7.bearings.node', '999')
    openWorkspace(path, restored ? {restoringWorkspace: true} : undefined)
    if (path.includes('tab=repair-works')) {
        await userEvent.setup().click(screen.getByRole('tab', {name: 'Подшипники'}))
    }

    expect(await screen.findByText('Справочник пуст.')).toBeVisible()
    expect(screen.getByText('Выберите запись в дереве слева.')).toBeVisible()
    expect(screen.queryByText('Запись недоступна в выбранном справочнике')).not.toBeInTheDocument()
})

test('явная ссылка на отсутствующую запись справочника сообщает о её недоступности', async () => {
    openWorkspace('/catalogs?node=999')
    expect(await screen.findByText('Запись недоступна в выбранном справочнике')).toBeVisible()
})

test.each([
    {
        source: 'прямая ссылка',
        restored: false,
        message: 'Запись недоступна в выбранном справочнике',
    },
    {source: 'восстановленный адрес', restored: true, message: 'Выберите дефект из дерева'},
])(
    'справочник дефектов различает источники отсутствующего выбора: $source',
    async ({restored, message}) => {
        openWorkspace(
            '/catalogs?tab=defects&node=999',
            restored ? {restoringWorkspace: true} : undefined,
        )
        expect(await screen.findByText('В этой группе нет дефектов.')).toBeVisible()

        const details = within(screen.getByRole('region', {name: 'Свойства записи справочника'}))
        expect(details.getByText(message)).toBeVisible()
    },
)

function mockDefectRefreshFailure() {
    const itemsKey = queryKeys.catalogs.itemsByCatalogs([2])
    const cachedItems: CatalogItem[] = [
        {
            id: 21,
            catalog_id: 2,
            catalog_category_id: null,
            parent_id: null,
            path: null,
            name: 'Износ опоры',
            ciid: null,
            order_index: 0,
            deleted_at: null,
            details: null,
        },
    ]
    const catalogs: Catalog[] = [
        {
            id: 2,
            type: 'diag_state',
            cid: 'TEST_DS_MAIN',
            name: null,
            description: null,
            is_editable_by_user: false,
        },
    ]
    queryClient.setQueryData(queryKeys.catalogs.list, catalogs)
    queryClient.setQueryData(itemsKey, cachedItems, {updatedAt: 0})
    const defaults = queryClient.getQueryDefaults(itemsKey)
    queryClient.setQueryDefaults(itemsKey, {...defaults, retry: false})
    onTestFinished(() => queryClient.setQueryDefaults(itemsKey, defaults))
    vi.mocked(catalogsRepository.getItemsByCatalogs).mockRejectedValueOnce(new Error('Нет связи'))
    return {itemsKey, cachedItems, catalogs}
}

test('прямая ссылка на дефект показывает ошибку обновления и позволяет повторить загрузку', async () => {
    const {itemsKey, cachedItems, catalogs} = mockDefectRefreshFailure()
    openWorkspace('/catalogs?tab=defects&node=999')
    expect(await screen.findByRole('button', {name: 'Износ опоры'})).toBeVisible()
    await waitFor(() => expect(queryClient.getQueryState(itemsKey)?.status).toBe('error'))

    const details = within(screen.getByRole('region', {name: 'Свойства записи справочника'}))
    expect(await details.findByRole('alert')).toHaveTextContent(
        'Не удалось загрузить выбранный дефект',
    )
    expect(details.queryByText('Выберите дефект из дерева')).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Износ опоры'})).toBeVisible()
    vi.mocked(catalogsRepository.getCatalogs).mockResolvedValueOnce(catalogs)
    vi.mocked(catalogsRepository.getItemsByCatalogs).mockResolvedValueOnce(cachedItems)
    await userEvent.setup().click(details.getByRole('button', {name: 'Повторить'}))
    expect(await details.findByText('Запись недоступна в выбранном справочнике')).toBeVisible()
    expect(queryClient.getQueryState(itemsKey)?.status).toBe('success')
    expect(screen.getByRole('button', {name: 'Износ опоры'})).toBeVisible()
})

test.each([
    {source: 'обычный вход', saved: false},
    {source: 'сохранённый выбор', saved: true},
])('справочник дефектов показывает подсказку при ошибке обновления ($source)', async ({saved}) => {
    const {itemsKey} = mockDefectRefreshFailure()
    if (saved) localStorage.setItem('diez.catalogs.7.defects.node', '999')
    openWorkspace('/catalogs?tab=defects')
    expect(await screen.findByRole('button', {name: 'Износ опоры'})).toBeVisible()
    await waitFor(() => expect(queryClient.getQueryState(itemsKey)?.status).toBe('error'))

    const details = within(screen.getByRole('region', {name: 'Свойства записи справочника'}))
    expect(details.getByText('Выберите дефект из дерева')).toBeVisible()
    expect(details.queryByRole('alert')).not.toBeInTheDocument()
})

function mockBearingCatalog() {
    vi.mocked(catalogsRepository.getCatalogs).mockResolvedValueOnce([
        {
            id: 1,
            type: 'bearing',
            cid: null,
            name: null,
            description: null,
            is_editable_by_user: false,
        },
    ])
    vi.mocked(catalogsRepository.getCategories).mockResolvedValueOnce([
        {
            id: 10,
            catalog_id: 1,
            parent_id: null,
            name: 'Фирма подшипников',
            ciid: null,
            path: null,
            order_index: 0,
            deleted_at: null,
        },
    ])
}

test('справочник восстанавливает действительную сохранённую запись при смене вкладки', async () => {
    mockBearingCatalog()
    localStorage.setItem('diez.catalogs.7.bearings.node', 'bearing-folder:10')
    const router = openWorkspace('/catalogs?tab=repair-works')
    await userEvent.setup().click(screen.getByRole('tab', {name: 'Подшипники'}))

    expect(await screen.findByRole('heading', {name: 'Фирма подшипников'})).toBeVisible()
    expect(new URLSearchParams(router.state.location.search).get('node')).toBe('bearing-folder:10')
})

test.each([
    {
        source: 'явной ссылки',
        state: undefined,
        message: 'Запись недоступна в выбранном справочнике',
    },
    {
        source: 'восстановленного раздела',
        state: {restoringWorkspace: true},
        message: 'Выберите запись в дереве слева.',
    },
])(
    'устаревший адрес из $source сохраняет предыдущий выбор справочника',
    async ({state, message}) => {
        mockBearingCatalog()
        localStorage.setItem('diez.catalogs.7.bearings.node', 'bearing-folder:10')
        const router = openWorkspace('/catalogs?node=999', state)
        await screen.findByRole('button', {name: 'Фирма подшипников'})
        expect(screen.getByText(message)).toBeVisible()

        await act(() => router.navigate('/catalogs'))

        expect(await screen.findByRole('heading', {name: 'Фирма подшипников'})).toBeVisible()
    },
)

test('действительная явная ссылка запоминает запись справочника', async () => {
    mockBearingCatalog()
    const router = openWorkspace('/catalogs?node=10')
    expect(await screen.findByRole('heading', {name: 'Фирма подшипников'})).toBeVisible()

    await act(() => router.navigate('/catalogs'))

    expect(screen.getByRole('heading', {name: 'Фирма подшипников'})).toBeVisible()
})

test.each(['/catalogs', '/catalogs?node=999'])(
    'ошибка загрузки списка каталогов в %s отображается вместо бесконечной загрузки',
    async (path) => {
        vi.mocked(catalogsRepository.getCatalogs).mockRejectedValueOnce(new Error('Ошибка сети'))
        openWorkspace(path)
        expect(await screen.findByText('Не удалось загрузить справочник.')).toBeVisible()
        expect(
            screen.queryByText('Запись недоступна в выбранном справочнике'),
        ).not.toBeInTheDocument()
    },
)

test('частичная загрузка справочника не объявляет запись из ссылки недоступной', async () => {
    mockBearingCatalog()
    vi.mocked(catalogsRepository.getItemBases).mockResolvedValueOnce([
        {
            id: 11,
            catalog_id: 1,
            parent_id: 20,
            name: 'Подшипник без доступной группы',
            ciid: null,
            path: null,
            order_index: 0,
            deleted_at: null,
            details: {kind: 'rolling'},
        },
    ])
    openWorkspace('/catalogs?node=999')
    await screen.findByRole('button', {name: 'Фирма подшипников'})
    expect(screen.queryByText('Запись недоступна в выбранном справочнике')).not.toBeInTheDocument()
    expect(screen.getByText('Справочник загружен не полностью')).toBeVisible()
})

test('предзагрузка ждёт запросы экрана и открывает подшипники без полной выгрузки элементов', async () => {
    let finishPlacements!: () => void
    const placements = new Promise<Awaited<ReturnType<typeof equipmentRepository.getPlacements>>>(
        (resolve) => {
            finishPlacements = () => resolve([])
        },
    )
    vi.mocked(equipmentRepository.getPlacements).mockReturnValueOnce(placements)
    vi.mocked(catalogsRepository.getCatalogs).mockResolvedValueOnce([
        {
            id: 1,
            type: 'bearing',
            cid: null,
            name: null,
            description: null,
            is_editable_by_user: true,
        },
    ])
    openWorkspace('/trends')
    await screen.findByRole('heading', {name: 'Тренды'})
    expect(catalogsRepository.getCatalogs).not.toHaveBeenCalled()

    finishPlacements()
    await waitFor(() =>
        expect(queryClient.getQueryData(queryKeys.catalogs.itemBases(1))).toEqual([]),
    )
    expect(catalogsRepository.getCatalogs).toHaveBeenCalledTimes(1)
    expect(catalogsRepository.getCategories).toHaveBeenCalledTimes(1)
    expect(catalogsRepository.getItemsByCatalogs).not.toHaveBeenCalled()
    expect(catalogsRepository.getItemBases).toHaveBeenCalledTimes(1)
    expect(queryClient.getQueryDefaults(queryKeys.catalogs.list)).toMatchObject({
        staleTime: Infinity,
        gcTime: Infinity,
    })

    await userEvent.setup().click(screen.getByRole('link', {name: 'Справочники'}))
    expect(await screen.findByText('Справочник пуст.')).toBeVisible()
    expect(catalogsRepository.getCatalogs).toHaveBeenCalledTimes(1)
    expect(catalogsRepository.getItemsByCatalogs).not.toHaveBeenCalled()
})

test('при открытии дефектов перечитывает общий список параметров и рекомендаций старше минуты', async () => {
    const base = {name: null, cid: null, description: null, is_editable_by_user: false}
    queryClient.setQueryData(queryKeys.catalogs.list, [
        {...base, id: 3, type: 'diag_param'},
        {...base, id: 4, type: 'repair_task'},
    ])
    queryClient.setQueryData(queryKeys.catalogs.itemsByCatalogs([3, 4]), [], {
        updatedAt: Date.now() - 61_000,
    })
    openWorkspace('/catalogs?tab=defects')
    await waitFor(() => expect(catalogsRepository.getItemsByCatalogs).toHaveBeenCalledWith([3, 4]))
    expect(catalogsRepository.getItemsByCatalogs).toHaveBeenCalledTimes(1)
})

test('выбор записи на каждой вкладке открывает её свойства справа', async () => {
    const catalog = {cid: null, name: null, description: null, is_editable_by_user: false}
    vi.mocked(catalogsRepository.getCatalogs).mockResolvedValueOnce([
        {...catalog, id: 1, type: 'bearing'},
        {...catalog, id: 2, type: 'diag_state', cid: 'TEST_DS_MAIN'},
        {...catalog, id: 3, type: 'diag_param'},
        {...catalog, id: 4, type: 'repair_task'},
    ])
    const base = {parent_id: null, path: null, order_index: 0, deleted_at: null}
    vi.mocked(catalogsRepository.getCategories).mockResolvedValueOnce([
        {...base, id: 10, catalog_id: 1, name: 'Завод подшипников', ciid: null},
    ])
    vi.mocked(catalogsRepository.getItemBases).mockResolvedValueOnce([
        ...Array.from({length: 81}, (_, index) => ({
            ...base,
            id: index + 100,
            catalog_id: 1,
            parent_id: 10,
            name: `Модель ${index + 1}`,
            details: {kind: 'rolling'},
        })),
        {
            ...base,
            id: 11,
            catalog_id: 1,
            parent_id: 10,
            name: '6205',
            details: {kind: 'rolling', d_in_mm: 25},
            order_index: 1,
        },
        {...base, id: 12, catalog_id: 1, parent_id: 10, name: '6304', details: {kind: 'rolling'}},
    ])
    const record = {...base, catalog_category_id: null}
    const catalogItems: CatalogItem[] = [
        {...record, id: 21, catalog_id: 2, ciid: 'D1', name: 'Износ опоры', details: null},
        {
            ...record,
            id: 22,
            catalog_id: 2,
            ciid: 'D2',
            name: 'Справочный дефект',
            details: {
                sourceTargetClassId: 167,
                targetIndex: '7',
                repairJobsRaw: [{name: 'Осмотреть опору'}],
                associations: [
                    {
                        relationCode: null,
                        relation: 'or',
                        locators: [{referenceParameterCiid: 'P2'}],
                    },
                ],
            },
        },
        {
            ...record,
            id: 31,
            catalog_id: 3,
            ciid: 'P1',
            name: 'Амплитуда',
            details: {targetEntryNumber: '3', limits: {high: {effectiveScript: '12.5'}}},
        },
        {...record, id: 41, catalog_id: 4, ciid: '4', name: 'Заменить подшипник', details: null},
    ]
    vi.mocked(catalogsRepository.getItemsByCatalogs).mockImplementation(async (ids) =>
        catalogItems.filter((item) => ids.includes(item.catalog_id)),
    )
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method !== apiMethods.getReferenceDefectCardRules) return parse([])
        if (
            args.data &&
            typeof args.data === 'object' &&
            'catalogItemId' in args.data &&
            args.data.catalogItemId === 22
        )
            return parse({
                contractVersion: 1,
                catalogItemId: 22,
                catalogCard: {},
                linkOrigin: 'none',
                sourceIds: [],
                rules: [],
            })
        return parse({
            contractVersion: 1,
            catalogItemId: 21,
            catalogCard: {categoryPath: 'Подшипник/Подшипник качения'},
            linkOrigin: 'explicit',
            sourceIds: [3],
            rules: [
                {
                    sourceId: 3,
                    name: 'Правило для износа опоры',
                    targetClassId: 167,
                    targetNumber: 0,
                    disabled: false,
                    repairJobIds: ['4'],
                    associations: [
                        {
                            relationCode: 0,
                            locators: [{referenceParameterName: 'Амплитуда дефекта'}],
                        },
                    ],
                },
            ],
        })
    })
    const user = userEvent.setup()
    const router = openWorkspace('/catalogs')
    const tree = within(await screen.findByRole('complementary', {name: 'Дерево справочника'}))
    const properties = () =>
        within(screen.getByRole('region', {name: 'Свойства записи справочника'}))
    const search = tree.getByRole('textbox', {name: 'Поиск по справочнику'})
    expect(await tree.findByRole('button', {name: 'Развернуть'})).toHaveAttribute(
        'aria-expanded',
        'false',
    )
    search.focus()
    await user.keyboard('6205')
    expect(tree.getByRole('button', {name: '6205'})).toBeVisible()
    expect(tree.queryByRole('button', {name: '6304'})).not.toBeInTheDocument()
    expect(tree.getByRole('button', {name: 'Свернуть', expanded: true})).toBeDisabled()
    expect(catalogsRepository.getItemBases).toHaveBeenCalledTimes(1)
    await user.clear(search)
    expect(tree.getByRole('button', {name: 'Развернуть'})).toHaveAttribute('aria-expanded', 'false')
    await user.click(await tree.findByRole('button', {name: 'Развернуть'}))
    expect(tree.queryByRole('button', {name: '6205'})).not.toBeInTheDocument()
    await user.click(tree.getByRole('button', {name: 'Показать ещё'}))
    await user.click(tree.getByRole('button', {name: '6205'}))
    expect(properties().getByRole('combobox', {name: 'Фирма'})).toHaveTextContent(
        'Завод подшипников',
    )
    expect(properties().getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})).toHaveValue(25)
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    expect(screen.getByRole('separator', {name: 'Ширина дерева справочника'})).toHaveAttribute(
        'tabindex',
        '0',
    )
    await user.click(await screen.findByRole('button', {name: 'Износ опоры'}))
    expect(await properties().findByRole('cell', {name: 'Амплитуда дефекта'})).toBeVisible()
    const targetElement = () => within(properties().getByRole('group', {name: 'Целевой элемент'}))
    expect(targetElement().getByText('Тип').nextElementSibling).toHaveTextContent(/^Опора$/)
    expect(targetElement().getByText('Номер').nextElementSibling).toHaveTextContent(/^1$/)
    expect(targetElement().queryByRole('combobox')).not.toBeInTheDocument()
    expect(targetElement().queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(properties().queryByText('Код', {selector: 'dt'})).not.toBeInTheDocument()
    expect(properties().getByRole('columnheader', {name: 'Код'})).toBeVisible()
    expect(properties().queryByText('D1', {selector: 'dd'})).not.toBeInTheDocument()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            method: apiMethods.getReferenceDefectCardRules,
            data: {catalogItemId: 21},
        }),
        expect.any(Function),
    )
    await user.click(screen.getByRole('button', {name: 'Справочный дефект'}))
    expect(await properties().findByRole('cell', {name: 'P2'})).toBeVisible()
    await waitFor(() =>
        expect(properties().queryByText('Загрузка правила…')).not.toBeInTheDocument(),
    )
    expect(
        properties().queryByText('Показаны свойства из справочной записи'),
    ).not.toBeInTheDocument()
    expect(targetElement().getByText('Тип').nextElementSibling).toHaveTextContent(/^Опора$/)
    expect(targetElement().getByText('Номер').nextElementSibling).toHaveTextContent(/^7$/)
    expect(properties().getByText('Осмотреть опору')).toBeVisible()
    expect(properties().getByText('ИЛИ')).toBeVisible()
    await user.click(screen.getByRole('tab', {name: 'Диагностические параметры'}))
    await user.click(await screen.findByRole('button', {name: 'Амплитуда'}))
    expect(properties().getByText('12.5')).toBeVisible()
    await user.click(screen.getByRole('tab', {name: 'Рекомендации'}))
    await user.click(await screen.findByRole('button', {name: 'Заменить подшипник'}))
    expect(properties().getByText('4')).toBeVisible()
    const reads = vi.mocked(catalogsRepository.getItemsByCatalogs).mock.calls
    expect(reads.filter(([ids]) => ids.includes(3) || ids.includes(4))).toEqual([[[3, 4]]])
    expect(properties().queryByRole('button')).not.toBeInTheDocument()

    await act(() => router.navigate('/catalogs?tab=defects&node=21'))
    expect(await properties().findByRole('heading', {name: 'Износ опоры'})).toBeVisible()
    await act(() => router.navigate('/catalogs?tab=defects'))
    expect(properties().getByRole('heading', {name: 'Износ опоры'})).toBeVisible()
})

test('в свойствах можно изменить идентификатор, редактор защищает уход с правками', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === 'unit' && args.method === 'getList') {
            const {unitFixture} =
                await import('@/features/equipment-tree/api/Tests/__fixtures__/equipment')
            return parse([{...unitFixture, id: 2, placement_id: 1, name: 'Насос', unitid: 'Насос'}])
        }
        return parse({
            contractVersion: 3,
            id: 2,
            name: 'Насос',
            unitid: 'Насос',
            isVertical: false,
            propertiesPersisted: false,
            rawMaxInspectIntervalDays: 100,
            properties: {
                templateName: null,
                masterShaftNo: null,
                maxInspectIntervalDays: 100,
                monitoring: false,
                reportId: -1,
                sourceTemplateUnitId: null,
            },
            availableMasterShafts: [],
            warnings: [],
        })
    })
    const user = userEvent.setup()
    const router = openWorkspace('/database?node=unit%3A2')
    const node = await screen.findByRole('button', {name: 'Насос - Насос'})
    await user.pointer({keys: '[MouseRight]', target: node})
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByLabelText('Название')).toHaveValue('Насос')
    const identifier = within(dialog).getByLabelText('Идентификатор')
    expect(identifier).toBeEnabled()
    expect(identifier).not.toHaveAttribute('readonly')
    expect(router.state.location.pathname).toBe('/database')
    await user.keyboard('{Escape}')
    const main = screen.getByRole('main')
    expect(await within(main).findByLabelText('Название блока')).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.type(within(main).getByLabelText('Название блока'), ' правка')
    expect(screen.getByRole('button', {name: 'Удалить агрегат'})).toBeDisabled()
    await user.click(screen.getByRole('link', {name: 'Главная'}))
    await user.click(await screen.findByRole('button', {name: 'Остаться'}))
    expect(router.state.location.pathname).toBe('/database')
    expect(within(main).getByLabelText('Название блока')).toHaveValue('Блок правка')
})

test('удаление из контекстного меню убирает агрегат из дерева после обновления списка', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (args, parse) => parse(args.data))
    try {
        const user = userEvent.setup()
        openWorkspace('/database?node=unit%3A2')
        const node = await screen.findByRole('button', {name: 'Насос - Насос'})
        await user.pointer({keys: '[MouseRight]', target: node})
        await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
        vi.mocked(getUnitList).mockResolvedValueOnce([])
        await user.click(screen.getByRole('button', {name: 'Подтвердить удаление'}))
        await waitFor(() =>
            expect(screen.queryByRole('button', {name: 'Насос - Насос'})).not.toBeInTheDocument(),
        )
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    } finally {
        request.mockRestore()
    }
})

test('редактирует существующий подшипник и обновляет карточку без повторного чтения списка', async () => {
    vi.mocked(catalogsRepository.getCatalogs).mockResolvedValueOnce([
        {
            id: 1,
            type: 'bearing',
            cid: null,
            name: null,
            description: null,
            is_editable_by_user: true,
        },
    ])
    vi.mocked(catalogsRepository.getCategories).mockResolvedValueOnce([
        {
            id: 10,
            catalog_id: 1,
            parent_id: null,
            name: 'Завод',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
    ])
    const item = {
        id: 11,
        catalog_id: 1,
        parent_id: 10,
        name: '6205',
        path: null,
        order_index: 0,
        deleted_at: null,
        details: {kind: 'rolling', d_in_mm: 25, type_id: '12', sourceId: 39},
    }
    vi.mocked(catalogsRepository.getItemBases).mockResolvedValueOnce([item])
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_request, parse) => parse({...item, name: '6205-2RS'}))
    openWorkspace('/catalogs?tab=bearings&node=11')
    const user = userEvent.setup()
    const save = await screen.findByRole('button', {name: 'Сохранить'})
    const name = screen.getByRole('textbox', {name: 'Название'})
    const diameter = screen.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})
    expect(save).toBeDisabled()
    expect(name).toBeEnabled()
    expect(diameter).toBeEnabled()
    expect(name).toHaveValue('6205')
    expect(screen.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})).toHaveValue(25)
    await user.clear(name)
    await user.keyboard('6205-2RS')
    expect(save).toBeEnabled()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(name).toHaveValue('6205')
    expect(save).toBeDisabled()
    await user.clear(name)
    await user.keyboard('6205-2RS')
    await user.click(save)
    expect(await screen.findByRole('heading', {name: '6205-2RS'})).toBeVisible()
    expect(name).toBeEnabled()
    expect(name).toHaveValue('6205-2RS')
    expect(save).toBeDisabled()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            method: apiMethods.update,
            data: {id: 11, name: '6205-2RS', parent_id: 10, details: item.details},
        }),
        expect.any(Function),
        expect.objectContaining({isCurrent: expect.any(Function)}),
    )
    expect(catalogsRepository.getItemBases).toHaveBeenCalledExactlyOnceWith(1)
})

test.each([
    {source: 'исторический вид', sameNamedFolder: false, parentAfterClear: 10},
    {source: 'одноимённая папка', sameNamedFolder: true, parentAfterClear: 30},
])('показывает виды при смене фирмы ($source)', async ({sameNamedFolder, parentAfterClear}) => {
    const base = {catalog_id: 1, path: null, ciid: null, order_index: 0, deleted_at: null}
    const original = {
        ...base,
        id: 21,
        parent_id: 30,
        name: '6205',
        details: {kind: 'rolling', type_id: 31, sourceId: 39},
    }
    vi.mocked(catalogsRepository.getCatalogs).mockResolvedValueOnce([
        {
            id: 1,
            type: 'bearing',
            cid: null,
            name: null,
            description: null,
            is_editable_by_user: true,
        },
    ])
    vi.mocked(catalogsRepository.getCategories).mockResolvedValueOnce([
        {...base, id: 10, parent_id: null, name: 'SKF'},
        {...base, id: 11, parent_id: null, name: 'FAG'},
        ...(sameNamedFolder ? [{...base, id: 30, parent_id: 10, name: 'Прежний вид SKF'}] : []),
    ])
    vi.mocked(catalogsRepository.getItemBases).mockResolvedValueOnce([
        original,
        {...base, id: 30, parent_id: 10, name: 'Прежний вид SKF', details: null, ciid: '1_type'},
        {...base, id: 31, parent_id: 10, name: 'Шариковые SKF', details: null},
        {...base, id: 32, parent_id: 11, name: 'Роликовые FAG', details: null},
    ])
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        const data = args.data as Partial<CatalogItemBase>
        if (args.method === apiMethods.create) return parse({...base, ...data, id: 40})
        return parse({...original, ...data})
    })
    openWorkspace('/catalogs?tab=bearings&node=21')
    const user = userEvent.setup()
    const firm = await screen.findByRole('combobox', {name: 'Фирма'})
    const type = () => screen.getByRole('combobox', {name: 'Вид'})
    expect(firm).toHaveTextContent('SKF')
    expect(type()).toHaveTextContent('Шариковые SKF')
    await user.click(type())
    screen.getByRole('option', {name: 'Не выбрано'}).focus()
    await user.keyboard('{Enter}')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(type()).toHaveTextContent('Не выбрано')
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            method: apiMethods.update,
            data: {
                id: 21,
                name: '6205',
                parent_id: parentAfterClear,
                details: {kind: 'rolling', type_id: null, sourceId: 39},
            },
        }),
        expect.any(Function),
        expect.objectContaining({isCurrent: expect.any(Function)}),
    )
    await user.click(firm)
    screen.getByRole('option', {name: 'FAG'}).focus()
    await user.keyboard('{Enter}')
    expect(type()).toHaveTextContent('Не выбрано')
    await user.click(type())
    expect(screen.getByRole('option', {name: 'Роликовые FAG'})).toBeVisible()
    expect(screen.queryByRole('option', {name: 'Шариковые SKF'})).toBeNull()
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', {name: 'Добавить новый вид'}))
    screen.getByRole('textbox', {name: 'Название вида'}).focus()
    await user.keyboard('Новый вид FAG')
    expect(screen.getByRole('textbox', {name: 'Название вида'})).toHaveValue('Новый вид FAG')
    await user.click(screen.getByRole('button', {name: 'Сохранить вид'}))
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: expect.objectContaining({
                catalog_id: 1,
                parent_id: 11,
                details: null,
                name: 'Новый вид FAG',
            }),
        }),
        expect.any(Function),
    )
    expect(await screen.findByRole('combobox', {name: 'Вид'})).toHaveTextContent('Новый вид FAG')
    const save = screen.getByRole('button', {name: 'Сохранить'})
    await user.click(save)
    await waitFor(() => expect(save).toBeDisabled())
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.update,
            data: {
                id: 21,
                name: '6205',
                parent_id: 11,
                details: {kind: 'rolling', type_id: '40', sourceId: 39},
            },
        }),
        expect.any(Function),
        expect.objectContaining({isCurrent: expect.any(Function)}),
    )
})

test('показывает модели из подпапки прямо под фирмой и сохраняет их связи', async () => {
    vi.mocked(catalogsRepository.getCatalogs).mockResolvedValueOnce([
        {
            id: 1,
            type: 'bearing',
            cid: null,
            name: null,
            description: null,
            is_editable_by_user: true,
        },
    ])
    const base = {catalog_id: 1, path: null, order_index: 0, deleted_at: null}
    const renamed = 'Новый завод'
    const firm = {...base, id: 10, parent_id: null, name: `${renamed}_coef`, ciid: null}
    const folder = {...base, id: 21, parent_id: 10, name: 'Шариковые', ciid: null}
    const bearing = {
        ...base,
        id: 22,
        parent_id: 21,
        name: '6205-2RS',
        details: {kind: 'rolling', type_id: null},
    }
    const type = {...base, id: 30, parent_id: firm.id, name: 'Радиальный', details: null}
    const unusedType = {...type, id: 31, name: 'Роликовый'}
    const nestedType = {...type, id: 32, parent_id: folder.id, name: 'Вложенный вид'}
    const sibling = {
        ...bearing,
        id: 23,
        parent_id: type.id,
        name: 'Соседняя модель',
        details: {
            kind: 'slide',
            d_shaft_mm: 45,
            axial_clearance_mm: '0.25',
            journal_pad_width_mm: 12.5,
            thrust_diameter_mm: '70',
            sourceId: 123,
        },
    }
    const copySource = {
        ...sibling,
        id: 25,
        parent_id: nestedType.id,
        name: 'Модель с вложенным видом',
    }
    const copiedName = 'Новая модель'
    const otherFirm = {...firm, id: 11, name: 'Другая фирма'}
    let categories: CatalogCategory[] = [otherFirm, folder]
    let items: CatalogItemBase[] = []
    vi.mocked(catalogsRepository.getCategories).mockImplementation(async () => categories)
    vi.mocked(catalogsRepository.getItemBases).mockImplementation(async () => items)
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (
            args.method === apiMethods.update &&
            args.data &&
            typeof args.data === 'object' &&
            'id' in args.data &&
            'deleted_at' in args.data &&
            typeof args.data.deleted_at === 'string'
        ) {
            const {id, deleted_at} = args.data
            if (args.iface === apiIfaces.catalogCategory)
                categories = categories.map((row) => (row.id === id ? {...row, deleted_at} : row))
            else items = items.map((row) => (row.id === id ? {...row, deleted_at} : row))
            return parse({id, deleted_at})
        }
        if (args.iface === apiIfaces.catalogCategory && args.method === apiMethods.update) {
            const {id, name} = args.data as {id: number; name: string}
            categories = categories.map((row) => (row.id === id ? {...row, name} : row))
            return parse(categories.find((row) => row.id === id))
        }
        if (args.method !== apiMethods.create) return parse([])
        if (args.iface === apiIfaces.catalogCategory) {
            categories = [...categories, firm]
            return parse(firm)
        }
        if (items.length > 0) {
            const data = args.data as Pick<CatalogItemBase, 'name' | 'parent_id' | 'details'>
            const created = {...base, ...data, id: 24}
            items = [...items, created]
            return parse(created)
        }
        items = [bearing, sibling, type, unusedType, nestedType, copySource]
        return parse(bearing)
    })
    openWorkspace('/catalogs')
    const user = userEvent.setup()

    const add = await screen.findByRole('button', {name: 'Добавить в справочник подшипников'})
    const toolbar = screen.getByLabelText('Действия с подшипниками')
    expect(within(toolbar).getAllByRole('button')).toHaveLength(2)
    const remove = within(toolbar).getByRole('button', {name: 'Удалить выбранную запись'})
    expect(remove).toBeVisible()
    await user.click(add)
    const addMenu = within(screen.getByRole('dialog', {name: 'Добавить в справочник подшипников'}))
    expect(addMenu.getByRole('button', {name: 'Добавить подшипник'})).toBeVisible()
    await user.click(addMenu.getByRole('button', {name: 'Добавить фирму'}))
    const creation = () => within(screen.getByRole('region', {name: 'Создание записи справочника'}))
    let name = creation().getByRole('textbox', {name: 'Название'})
    name.focus()
    await user.keyboard(renamed)
    await user.click(creation().getByRole('checkbox', {name: 'Добавить постфикс _coef'}))
    expect(name).toHaveValue(firm.name)
    await user.click(creation().getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('heading', {name: firm.name})).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.catalogCategory,
            method: apiMethods.create,
            data: {catalog_id: 1, parent_id: null, name: firm.name},
        },
        expect.any(Function),
    )
    await user.click(screen.getByRole('button', {name: otherFirm.name}))
    fireEvent.contextMenu(screen.getByRole('button', {name: firm.name}))
    const firmMenu = within(await screen.findByRole('menu'))
    expect(firmMenu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
        'Добавить подшипник',
        'Редактировать',
        'Удалить фирму',
    ])
    await user.click(firmMenu.getByRole('menuitem', {name: 'Редактировать'}))
    const editing = within(screen.getByRole('region', {name: 'Редактирование фирмы'}))
    expect(editing.getByRole('textbox', {name: 'Название'})).toHaveValue(firm.name)
    const coefficient = editing.getByRole('checkbox', {name: 'Добавить постфикс _coef'})
    expect(coefficient).toBeChecked()
    await user.click(coefficient)
    expect(editing.getByRole('textbox', {name: 'Название'})).toHaveValue(renamed)
    await user.click(editing.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('heading', {name: renamed})).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.catalogCategory,
            method: apiMethods.update,
            data: {id: firm.id, name: renamed},
        },
        expect.any(Function),
    )
    request.mockClear()

    await user.click(screen.getByRole('button', {name: otherFirm.name}))
    fireEvent.contextMenu(screen.getByRole('button', {name: renamed}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить подшипник'}))
    expect(creation().getByRole('combobox', {name: 'Фирма'})).toHaveTextContent(renamed)
    expect(creation().queryByRole('combobox', {name: 'Папка'})).not.toBeInTheDocument()
    expect(creation().getByRole('combobox', {name: 'Вид'})).toHaveTextContent('Не выбрано')
    name = creation().getByRole('textbox', {name: 'Название'})
    name.focus()
    await user.keyboard(bearing.name)
    await user.click(creation().getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('heading', {name: bearing.name})).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: expect.objectContaining({
                catalog_id: 1,
                parent_id: firm.id,
                name: bearing.name,
                details: expect.objectContaining({type_id: null}),
            }),
        }),
        expect.any(Function),
    )
    const tree = within(screen.getByRole('complementary', {name: 'Дерево справочника'}))
    expect(tree.queryByRole('button', {name: folder.name})).not.toBeInTheDocument()
    expect(tree.queryByRole('button', {name: type.name})).not.toBeInTheDocument()
    expect(tree.queryByRole('button', {name: unusedType.name})).not.toBeInTheDocument()
    expect(tree.queryByRole('button', {name: 'Развернуть'})).not.toBeInTheDocument()
    expect(tree.getByRole('button', {name: bearing.name})).toBeVisible()
    await user.click(tree.getByRole('button', {name: renamed}))
    expect(screen.getByText('Подшипников этой фирмы').nextElementSibling).toHaveTextContent(/^1$/)
    expect(
        within(screen.getByRole('region', {name: 'Виды подшипников'})).getByText(unusedType.name),
    ).toBeVisible()
    const bearingClass = within(tree.getByRole('tablist', {name: 'Класс подшипников'}))
    fireEvent.mouseDown(bearingClass.getByRole('tab', {name: 'Скольжения'}), {button: 0})
    await user.click(tree.getByRole('button', {name: sibling.name}))
    expect(screen.getByRole('combobox', {name: 'Вид'})).toHaveTextContent(type.name)
    fireEvent.mouseDown(bearingClass.getByRole('tab', {name: 'Качения'}), {button: 0})
    fireEvent.contextMenu(tree.getByRole('button', {name: bearing.name}))
    const bearingMenu = within(await screen.findByRole('menu'))
    await user.click(bearingMenu.getByRole('menuitem', {name: 'Удалить подшипник'}))
    const bearingDialog = screen.getByRole('dialog', {name: 'Удалить подшипник'})
    expect(bearingDialog).toHaveAccessibleDescription(`Удалить подшипник «${bearing.name}»?`)
    let dialog = within(bearingDialog)
    await user.click(dialog.getByRole('button', {name: 'Отмена'}))
    expect(request.mock.calls.filter(([args]) => args.method === apiMethods.update)).toHaveLength(0)
    fireEvent.contextMenu(tree.getByRole('button', {name: bearing.name}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить подшипник'}))
    dialog = within(screen.getByRole('dialog', {name: 'Удалить подшипник'}))
    await user.click(dialog.getByRole('button', {name: 'Удалить'}))
    await waitFor(() =>
        expect(tree.queryByRole('button', {name: bearing.name})).not.toBeInTheDocument(),
    )
    expect(await screen.findByText('Подшипник удалён')).toBeVisible()
    fireEvent.mouseDown(bearingClass.getByRole('tab', {name: 'Скольжения'}), {button: 0})
    expect(tree.getByRole('button', {name: sibling.name})).toHaveAttribute('aria-current', 'true')
    await user.click(tree.getByRole('button', {name: renamed}))
    expect(screen.getByText('Подшипников этой фирмы').nextElementSibling).toHaveTextContent(/^2$/)

    await user.click(tree.getByRole('button', {name: otherFirm.name}))
    fireEvent.contextMenu(tree.getByRole('button', {name: copySource.name}))
    await user.click(await screen.findByRole('menuitem', {name: 'Создать по примеру'}))
    expect(creation().getByRole('combobox', {name: 'Фирма'})).toHaveTextContent(renamed)
    expect(creation().getByRole('combobox', {name: 'Вид'})).toHaveTextContent(nestedType.name)
    expect(creation().queryByRole('combobox', {name: 'Папка'})).not.toBeInTheDocument()
    expect(creation().getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toHaveValue(45)
    expect(creation().getByRole('spinbutton', {name: 'Осевой зазор, мкм'})).toHaveValue(0.25)
    name = creation().getByRole('textbox', {name: 'Название'})
    expect(name).toHaveValue('')
    name.focus()
    await user.keyboard(copiedName)
    const renamedSource = {
        ...copySource,
        name: 'Обновлённый образец',
        details: {...copySource.details, d_shaft_mm: 99},
    }
    items = items.map((item) => (item.id === copySource.id ? renamedSource : item))
    await act(async () => {
        queryClient.setQueryData(queryKeys.catalogs.itemBases(1), items)
    })
    await tree.findByRole('button', {name: renamedSource.name})
    expect(name).toHaveValue(copiedName)
    expect(creation().getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toHaveValue(45)
    await user.click(creation().getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('heading', {name: copiedName})).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Вид'})).toHaveTextContent(nestedType.name)
    expect(tree.getByRole('button', {name: sibling.name})).toBeVisible()
    expect(items.find(({name}) => name === copiedName)?.details).not.toHaveProperty('sourceId')
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: expect.objectContaining({
                catalog_id: 1,
                parent_id: firm.id,
                name: copiedName,
                details: expect.objectContaining({
                    kind: 'slide',
                    d_shaft_mm: '45',
                    axial_clearance_mm: '0.25',
                    journal_pad_width_mm: 12.5,
                    thrust_diameter_mm: '70',
                    type_id: String(nestedType.id),
                }),
            }),
        }),
        expect.any(Function),
    )

    await user.click(tree.getByRole('button', {name: renamed}))
    expect(screen.getByText('Подшипников этой фирмы').nextElementSibling).toHaveTextContent(/^3$/)
    await user.click(tree.getByRole('button', {name: otherFirm.name}))
    fireEvent.contextMenu(tree.getByRole('button', {name: renamed}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить фирму'}))
    const firmDialog = screen.getByRole('dialog', {name: 'Удалить фирму'})
    expect(firmDialog).toHaveAccessibleDescription(
        'Удалить фирму «Новый завод»? Подшипников этой фирмы — 3.',
    )
    dialog = within(firmDialog)
    await user.click(dialog.getByRole('button', {name: 'Удалить'}))
    await waitFor(() => expect(tree.queryByRole('button', {name: renamed})).not.toBeInTheDocument())
    expect(await screen.findByText('Фирма удалена')).toBeVisible()
    expect(tree.queryByRole('button', {name: sibling.name})).not.toBeInTheDocument()
    expect(
        request.mock.calls
            .filter(([args]) => args.method === apiMethods.update)
            .map(([args]) => ({
                iface: args.iface,
                data: args.data,
            })),
    ).toEqual([
        {iface: apiIfaces.catalogItem, data: {id: bearing.id, deleted_at: expect.any(String)}},
        {iface: apiIfaces.catalogCategory, data: {id: firm.id, deleted_at: expect.any(String)}},
    ])
}, 15_000)
