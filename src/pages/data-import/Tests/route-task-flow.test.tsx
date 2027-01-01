import {act, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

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
                id: `unit:${id}`,
                sourceId: String(id),
                name: id === 12 ? 'Насос' : 'Вентилятор',
                parentId: 'placement:1',
                kind: 'unit',
                order: id,
            })),
    },
}))

let readRoutes: (uid: number) => Promise<unknown>
let readTypes: () => Promise<unknown>
let router: ReturnType<typeof createMemoryRouter>
const commands: string[] = []

beforeEach(() => {
    readRoutes = async (uid) =>
        [8, 9].map((id) => ({
            id,
            uid,
            name: id === 8 ? '' : '   ',
            routeTypeId: 1071,
            routeContractVersion: 5,
            items: [
                {
                    id: id * 10,
                    measurementConfig: {standard: {deviceType: id === 8 ? 'STD500' : 'STD3300'}},
                },
            ],
        }))
    readTypes = async () => [{id: 1071, catalog_id: 5, name: 'Основной'}]
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        commands.push(command.method)
        if (command.method === apiMethods.getDevices) return parse([])
        if (command.method === apiMethods.getMeasureRoutes) {
            const data = command.data as {uid: number}
            return parse(await readRoutes(data.uid))
        }
        if (command.method === apiMethods.getList && command.iface === apiIfaces.catalog)
            return parse([{id: 5, type: 'route', name: 'Типы маршрутов'}])
        if (command.method === apiMethods.getList && command.iface === apiIfaces.catalogItem)
            return parse(await readTypes())
        throw new Error('Неожиданный запрос ' + command.method)
    })
})

afterEach(() => {
    router?.dispose()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
    commands.length = 0
})

function open() {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    router = createMemoryRouter(routes, {
        initialEntries: ['/data-import?mode=routes&node=unit%3A12&route=8'],
    })
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
}

async function add() {
    const button = screen.getByRole('button', {name: 'Добавить маршрут'})
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)
}

test('собирает точные маршруты разных агрегатов, сохраняет название и удаляет только выбранную строку', async () => {
    open()
    const name = await screen.findByRole('textbox', {name: 'Название маршрута анализатора'})
    await userEvent.clear(name)
    await userEvent.type(name, 'Обход цеха')
    await add()
    const table = screen.getByRole('table', {name: 'Состав маршрута'})
    expect(within(table).getByText('Насос')).toBeVisible()
    expect(within(table).getByText('Маршрут №8')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Маршрут добавлен'})).toBeDisabled()
    await act(() => router.navigate('/data-import?mode=routes&node=unit%3A13&route=8'))
    await add()
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(within(table).getByText('Вентилятор')).toBeVisible()
    await userEvent.click(screen.getByRole('tab', {name: 'Приём'}))
    await userEvent.click(screen.getByRole('tab', {name: 'Маршруты'}))
    expect(screen.getByRole('textbox', {name: 'Название маршрута анализатора'})).toHaveValue(
        'Обход цеха',
    )
    expect(screen.getAllByRole('button', {name: /Удалить из маршрута/})).toHaveLength(2)
    await userEvent.click(
        screen.getByRole('button', {name: 'Удалить из маршрута: Насос, Маршрут №8'}),
    )
    const remaining = screen.getByRole('table', {name: 'Состав маршрута'})
    expect(within(remaining).queryByText('Насос')).not.toBeInTheDocument()
    expect(within(remaining).getByText('Вентилятор')).toBeVisible()
    const readMethods = new Set<string>([
        apiMethods.getList,
        apiMethods.getDevices,
        apiMethods.getMeasureRoutes,
    ])
    expect(commands.every((method) => readMethods.has(method))).toBe(true)
})

test('показывает тип, число функций и сохранённый прибор; добавляет конкретный маршрут', async () => {
    open()
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Добавить маршрут'})).toBeEnabled(),
    )
    const selector = screen.getByRole('combobox', {name: 'Тип маршрута агрегата'})
    await userEvent.click(selector)
    expect(screen.getByRole('option', {name: 'Основной · 1 функц. · СТД-500'})).toBeVisible()
    await userEvent.click(screen.getByRole('option', {name: 'Основной · 1 функц. · СТД-3300'}))
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('9')
    await add()
    expect(
        within(screen.getByRole('table', {name: 'Состав маршрута'})).getByText('Маршрут №9'),
    ).toBeVisible()
    expect(screen.getByRole('button', {name: 'Маршрут добавлен'})).toBeDisabled()
    await userEvent.click(selector)
    await userEvent.click(screen.getByRole('option', {name: 'Основной · 1 функц. · СТД-500'}))
    await add()
    expect(
        within(screen.getByRole('table', {name: 'Состав маршрута'})).getAllByRole('row'),
    ).toHaveLength(3)
})

test('меняет только выбранную строку задания, сохраняя остальные агрегаты', async () => {
    open()
    await add()
    await act(() => router.navigate('/data-import?mode=routes&node=unit%3A13&route=8'))
    await add()
    const table = screen.getByRole('table', {name: 'Состав маршрута'})
    const first = within(table).getByText('Насос').closest('tr')!
    first.focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(first).toHaveAttribute('aria-selected', 'true'))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('node')).toBe('unit:12'),
    )
    const selector = screen.getByRole('combobox', {name: 'Тип маршрута агрегата'})
    await waitFor(() => expect(selector).toBeEnabled())
    await userEvent.click(selector)
    await userEvent.click(
        await screen.findByRole('option', {name: 'Основной · 1 функц. · СТД-3300'}),
    )
    expect(within(first).getByText('Маршрут №9')).toBeVisible()
    const second = within(table).getByText('Вентилятор').closest('tr')!
    expect(within(second).getByText('Маршрут №8')).toBeVisible()
    expect(within(table).getAllByRole('row')).toHaveLength(3)
})

test('при нескольких маршрутах агрегата меняет выбранную строку, не соседнюю', async () => {
    const original = readRoutes
    readRoutes = async (uid) => {
        const rows = (await original(uid)) as Array<Record<string, unknown>>
        return [...rows, {...rows[0], id: 10, routeTypeId: 1072}]
    }
    readTypes = async () => [
        {id: 1071, catalog_id: 5, name: 'Основной'},
        {id: 1072, catalog_id: 5, name: 'Специальный'},
    ]
    open()
    await add()
    const selector = screen.getByRole('combobox', {name: 'Тип маршрута агрегата'})
    await userEvent.click(selector)
    await userEvent.click(screen.getByRole('option', {name: 'Основной · 1 функц. · СТД-3300'}))
    await add()
    const table = screen.getByRole('table', {name: 'Состав маршрута'})
    const first = within(table).getByText('Маршрут №8').closest('tr')!
    await userEvent.click(first)
    await userEvent.click(selector)
    await userEvent.click(screen.getByRole('option', {name: 'Специальный · 1 функц. · СТД-500'}))
    expect(within(first).getByText('Маршрут №10')).toBeVisible()
    expect(within(table).getByText('Маршрут №9')).toBeVisible()
    expect(within(table).getAllByRole('row')).toHaveLength(3)
})

test.each(['empty', 'error', 'loading'] as const)(
    'состояние %s нового агрегата не стирает состав',
    async (state) => {
        open()
        await add()
        let resolve: (value: unknown) => void = () => {}
        readRoutes = async () => {
            if (state === 'error') throw new Error('TIMEOUT')
            if (state === 'loading')
                return new Promise((done) => {
                    resolve = done
                })
            return []
        }
        await act(() => router.navigate('/data-import?mode=routes&node=unit%3A13&route=8'))
        const title =
            state === 'empty'
                ? 'У агрегата нет сохранённых маршрутов'
                : state === 'error'
                  ? 'Не удалось загрузить маршруты'
                  : 'Загрузка маршрутов…'
        expect(await screen.findByText(title)).toBeVisible()
        expect(screen.getByRole('button', {name: 'Добавить маршрут'})).toBeDisabled()
        expect(
            within(screen.getByRole('table', {name: 'Состав маршрута'})).getByText('Насос'),
        ).toBeVisible()
        if (state === 'loading') await act(async () => resolve([]))
    },
)

test('ошибка каталога типов оставляет выбор маршрута и состав доступными', async () => {
    readTypes = async () => {
        throw new Error('TIMEOUT')
    }
    open()
    expect(await screen.findByText(/Названия типов недоступны/)).toBeVisible()
    await add()
    expect(
        within(screen.getByRole('table', {name: 'Состав маршрута'})).getByText('Маршрут №8'),
    ).toBeVisible()
    readTypes = async () => [{id: 1071, catalog_id: 5, name: 'Основной'}]
    await userEvent.click(screen.getByRole('button', {name: 'Повторить загрузку типов'}))
    expect(
        await within(screen.getByRole('table', {name: 'Состав маршрута'})).findByText('Основной'),
    ).toBeVisible()
})
