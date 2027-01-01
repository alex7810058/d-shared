import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {Link, MemoryRouter, Route, Routes, useNavigate} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import type {CatalogItem} from '@/entities/catalog'
import {useSessionStore} from '@/entities/session'
import {catalogsRepository} from '@/features/catalog-tree'
import {apiIfaces, apiMethods, ApiResponseError, diezApi, queryKeys} from '@/shared/api'

import {CatalogsPage} from './CatalogsPage'

afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    useSessionStore.setState({user: null})
})

test('ремонтная работа с потомками сохраняет многострочное название без изменения кода', async () => {
    let work: CatalogItem = {
        id: 31,
        catalog_id: 3,
        catalog_category_id: 4,
        parent_id: 4,
        name: '1.2. Осмотреть опору',
        ciid: '1.2',
        path: '1.2',
        order_index: 0,
        deleted_at: null,
        details: null,
    }
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 8,
            type: 'diag_param',
            cid: null,
            name: null,
            description: null,
            is_editable_by_user: false,
        },
        {
            id: 3,
            type: 'repair_task',
            cid: '_ALL',
            name: null,
            description: null,
            is_editable_by_user: true,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([])
    const getItems = vi
        .spyOn(catalogsRepository, 'getItemsByCatalogs')
        .mockImplementation(async () => [
            work,
            {...work, id: 32, ciid: '1.2.1', name: '1.2.1. Проверить крепление'},
        ])
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getCapabilities) return parse({methods: {}})
        if (command.iface !== apiIfaces.catalogItem || command.method !== apiMethods.update)
            throw new Error('Неожиданная операция API')
        const {name} = command.data as {name: string}
        work = {...work, name}
        return parse(work)
    })

    const user = userEvent.setup()
    const client = new QueryClient()
    const repairListKey = queryKeys.catalogs.itemsByCatalogs([3])
    const otherListKey = queryKeys.catalogs.itemsByCatalogs([2])
    client.setQueryData(repairListKey, [work])
    client.setQueryData(otherListKey, [])
    const success = vi.spyOn(toast, 'success')
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={['/catalogs?tab=repair-works&node=1.2']}>
                <CatalogsPage />
            </MemoryRouter>
        </QueryClientProvider>,
    )

    const card = within(await screen.findByRole('region', {name: 'Свойства записи справочника'}))
    const name = card.getByRole('textbox', {name: 'Название работы'})
    const code = card.getByRole('textbox', {name: 'Код работы'})
    const cancel = card.getByRole('button', {name: 'Отмена'})
    const save = card.getByRole('button', {name: 'Сохранить'})
    const header = card.getByRole('heading', {name: work.name}).closest('header')
    expect(header).toContainElement(cancel)
    expect(header).toContainElement(save)
    const viewport = name.closest('[data-slot="scroll-area-viewport"]')
    expect(viewport).toBeInTheDocument()
    expect(viewport).not.toContainElement(header)
    expect(name).toHaveValue('Осмотреть опору')
    expect(name.tagName).toBe('TEXTAREA')
    expect(name).toHaveClass('resize-y')
    expect(code).toHaveValue('1.2')
    expect(code).toHaveAttribute('readonly')
    expect(cancel).toBeDisabled()
    expect(save).toBeDisabled()
    fireEvent.change(name, {target: {value: 'Черновик'}})
    await user.click(cancel)
    expect(name).toHaveValue('Осмотреть опору')
    expect(request.mock.calls.map(([command]) => command.method)).toEqual([
        apiMethods.getCapabilities,
    ])
    const updatedName = 'Проверить зазор опоры\nПроверить крепление'
    fireEvent.change(name, {target: {value: updatedName}})
    await user.click(save)

    expect(
        await card.findByRole('heading', {
            name: /1\.2\. Проверить зазор опоры\s+Проверить крепление/,
        }),
    ).toBeVisible()
    expect(name).toHaveValue(updatedName)
    expect(save).toBeDisabled()
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.catalogItem,
            method: apiMethods.update,
            data: {id: 31, name: `1.2. ${updatedName}`},
        },
        expect.any(Function),
    )
    expect(code).toHaveValue('1.2')
    await waitFor(() => expect(success).toHaveBeenCalledWith('Название ремонтной работы сохранено'))
    expect(getItems).toHaveBeenCalledTimes(1)
    expect(client.getQueryData(repairListKey)).toEqual([work])
    expect(client.getQueryState(otherListKey)?.isInvalidated).toBe(false)
})

function mockRepairCreation(items: CatalogItem[], beforeReply?: Promise<void>) {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 8,
            type: 'diag_param',
            cid: null,
            name: null,
            description: null,
            is_editable_by_user: false,
        },
        {
            id: 3,
            type: 'repair_task',
            cid: '_ALL',
            name: null,
            description: null,
            is_editable_by_user: true,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {
            id: 4,
            catalog_id: 3,
            parent_id: null,
            name: '_ALL',
            path: '_ALL',
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
    ])
    const getItems = vi
        .spyOn(catalogsRepository, 'getItemsByCatalogs')
        .mockImplementation(async () => [...items])
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getCapabilities) return parse({methods: {}})
        if (command.iface !== apiIfaces.catalogItem || command.method !== apiMethods.create)
            throw new Error('Неожиданная операция API')
        await beforeReply
        const data = command.data as Pick<
            CatalogItem,
            'catalog_id' | 'parent_id' | 'ciid' | 'name' | 'path' | 'order_index'
        >
        const saved = {
            ...data,
            id: 31 + items.length,
            details: null,
            catalog_category_id: null,
            deleted_at: null,
        }
        items.push(saved)
        return parse(saved)
    })
    return {request, getItems}
}

async function changeRepairCode(mode: string) {
    const original: CatalogItem = {
        id: 31,
        catalog_id: 3,
        catalog_category_id: null,
        parent_id: 4,
        name: '1. Осмотреть опору',
        ciid: '1',
        path: '_ALL/1. Осмотреть опору',
        order_index: 0,
        deleted_at: null,
        details: null,
    }
    const target = {...original, id: 32, ciid: '2.1', name: '2.1. Другая работа'}
    const saved = {
        ...target,
        id: original.id,
        name: '2.1. Осмотреть опору',
        path: '_ALL/2.1. Осмотреть опору',
    }
    const items = mode === 'существующий' ? [original, target] : [original]
    const {request} = mockRepairCreation(items)
    const error = vi.spyOn(toast, 'error')
    request.mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getCapabilities)
            return parse({
                repairWorkUpdatesById: true,
                methods: {[apiMethods.saveRepairWorkByCode]: true},
            })
        if (mode === 'устаревший') throw new Error('REPAIR_WORK_STALE')
        return parse(mode === 'неподтверждённый' ? {...saved, id: target.id} : saved)
    })
    const user = userEvent.setup()
    const client = new QueryClient()
    const repairListKey = queryKeys.catalogs.itemsByCatalogs([3])
    client.setQueryData(repairListKey, items)
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={['/catalogs?tab=repair-works&node=1']}>
                <CatalogsPage />
            </MemoryRouter>
        </QueryClientProvider>,
    )
    const code = await screen.findByRole('textbox', {name: 'Код работы'})
    await waitFor(() => expect(code).not.toHaveAttribute('readonly'))
    fireEvent.change(code, {target: {value: '2.1'}})
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(code).toHaveValue('1')
    fireEvent.change(code, {target: {value: '2.1'}})
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.saveRepairWorkByCode,
            data: {catalogItemId: 31, expectedCode: '1', code: '2.1', name: 'Осмотреть опору'},
        },
        expect.any(Function),
    )
    return {error, original, saved, target, client, repairListKey}
}

function repairWorks(code: string): CatalogItem[] {
    return [
        {
            id: 31,
            catalog_id: 3,
            catalog_category_id: null,
            parent_id: 4,
            name: '1. Осмотр',
            ciid: code,
            path: '_ALL/1. Осмотр',
            order_index: 0,
            deleted_at: null,
            details: null,
        },
    ]
}

test('работа со старым кодом после конфликта сохраняет ввод до отмены и получает новую версию', async () => {
    const works = repairWorks('1.')
    const {request} = mockRepairCreation(works)
    request.mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getCapabilities)
            return parse({methods: {}, catalogItemExpectedVersion: true})
        works[0] = {...works[0]!, name: '1. Изменено'}
        throw new ApiResponseError('CATALOG_ITEM_STALE')
    })
    const user = userEvent.setup()
    render(
        <QueryClientProvider client={new QueryClient()}>
            <MemoryRouter initialEntries={['/catalogs?tab=repair-works&node=1.']}>
                <CatalogsPage />
            </MemoryRouter>
        </QueryClientProvider>,
    )
    expect(await screen.findByRole('textbox', {name: 'Код работы'})).toHaveAttribute('readonly')
    fireEvent.change(screen.getByDisplayValue('Осмотр'), {target: {value: 'Ремонт'}})
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await screen.findByRole('heading', {name: '1. Изменено'})
    expect(screen.getByRole('textbox', {name: 'Название работы'})).toHaveValue('Ремонт')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    fireEvent.change(await screen.findByDisplayValue('Изменено'), {target: {value: 'Повтор'}})
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
            expected: {name: '1. Изменено', ciid: '1.'},
        }),
    )
})

test('при правке только текста сервер проверяет прежний код и полное название до записи', async () => {
    const works = repairWorks('1')
    const {request} = mockRepairCreation(works)
    request.mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getCapabilities)
            return parse({
                repairWorkUpdatesById: true,
                repairWorkExpectedName: true,
                methods: {[apiMethods.saveRepairWorkByCode]: true},
            })
        works[0] = {...works[0]!, name: '1. Изменено'}
        throw new Error('REPAIR_WORK_STALE')
    })
    const error = vi.spyOn(toast, 'error')
    render(
        <QueryClientProvider client={new QueryClient()}>
            <MemoryRouter initialEntries={['/catalogs?tab=repair-works&node=1']}>
                <CatalogsPage />
            </MemoryRouter>
        </QueryClientProvider>,
    )
    const code = await screen.findByRole('textbox', {name: 'Код работы'})
    await waitFor(() => expect(code).not.toHaveAttribute('readonly'))
    fireEvent.change(screen.getByDisplayValue('Осмотр'), {target: {value: 'Ремонт'}})
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(error).toHaveBeenCalled())
    await screen.findByRole('heading', {name: '1. Изменено'})
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(error).toHaveBeenCalledTimes(2))
    expect(request).toHaveBeenLastCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.saveRepairWorkByCode,
            data: {
                catalogItemId: 31,
                expectedCode: '1',
                expectedName: '1. Осмотр',
                code: '1',
                name: 'Ремонт',
            },
        },
        expect.any(Function),
    )
})

test('при смене кода сообщает об устаревшей работе без технического кода', async () => {
    const {error} = await changeRepairCode('устаревший')
    await waitFor(() => expect(error).toHaveBeenCalled())
    expect(error).toHaveBeenCalledWith('Не удалось сохранить ремонтную работу', {
        description: 'Состав или свойства работ изменились. Проверьте ветку ещё раз.',
    })
})

test('смена кода не подменяет исходную запись при неверном идентификаторе в ответе', async () => {
    const {error, original, client, repairListKey} = await changeRepairCode('неподтверждённый')
    await waitFor(() => expect(error).toHaveBeenCalled())
    expect(client.getQueryData(repairListKey)).toEqual([original])
    expect(screen.getByRole('heading', {name: original.name})).toBeVisible()
})

test.each(['новый', 'существующий'])(
    'смена кода перемещает только выбранную работу, целевой код %s',
    async (mode) => {
        const {original, saved, target, client, repairListKey} = await changeRepairCode(mode)
        expect(await screen.findByRole('heading', {name: saved.name})).toBeVisible()
        expect(screen.getByRole('button', {name: saved.name})).toHaveAttribute(
            'aria-current',
            'true',
        )
        expect(screen.queryByRole('button', {name: original.name})).toBeNull()
        const expected = mode === 'существующий' ? [saved, target] : [saved]
        expect(screen.queryAllByRole('button', {name: target.name})).toHaveLength(
            expected.length - 1,
        )
        expect(client.getQueryData(repairListKey)).toEqual(expected)
        expect(client.getQueryData(queryKeys.catalogs.itemsByCatalogs([3, 8]))).toEqual(expected)
    },
)

test('дочерняя работа создаётся в общей категории и открывается по коду', async () => {
    const items: CatalogItem[] = []
    const {request, getItems} = mockRepairCreation(items)
    const user = userEvent.setup()
    const client = new QueryClient()
    const repairListKey = queryKeys.catalogs.itemsByCatalogs([2, 3])
    const otherListKey = queryKeys.catalogs.itemsByCatalogs([2])
    client.setQueryData(repairListKey, [])
    client.setQueryData(otherListKey, [])
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={['/catalogs?tab=repair-works']}>
                <CatalogsPage />
            </MemoryRouter>
        </QueryClientProvider>,
    )
    fireEvent.change(await screen.findByRole('textbox', {name: 'Поиск по рекомендациям'}), {
        target: {value: 'другая работа'},
    })
    await user.click(await screen.findByRole('button', {name: 'Добавить ремонтную работу'}))
    fireEvent.change(screen.getByRole('textbox', {name: 'Код работы'}), {target: {value: '1.2.3'}})
    fireEvent.change(screen.getByRole('textbox', {name: 'Название работы'}), {
        target: {value: 'Проверить крепление'},
    })
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('heading', {name: '1.2.3. Проверить крепление'})).toBeVisible()
    expect(screen.getByRole('button', {name: '1.2.3. Проверить крепление'})).toHaveAttribute(
        'aria-current',
        'true',
    )
    expect(screen.getByRole('textbox', {name: 'Название работы'})).toHaveValue(
        'Проверить крепление',
    )
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: {
                catalog_id: 3,
                parent_id: 4,
                ciid: '1.2.3',
                name: '1.2.3. Проверить крепление',
                path: '_ALL/1.2.3. Проверить крепление',
                order_index: 0,
            },
        },
        expect.any(Function),
    )

    await user.click(screen.getByRole('button', {name: 'Добавить ремонтную работу'}))
    fireEvent.change(screen.getByRole('textbox', {name: 'Код работы'}), {target: {value: '1.2.3'}})
    fireEvent.change(screen.getByRole('textbox', {name: 'Название работы'}), {
        target: {value: 'Другая работа'},
    })
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('heading', {name: '1.2.3. Другая работа'})).toBeVisible()
    expect(screen.getByRole('button', {name: '1.2.3. Проверить крепление'})).toBeVisible()
    expect(screen.getByRole('button', {name: '1.2.3. Другая работа'})).toHaveAttribute(
        'aria-current',
        'true',
    )
    expect(getItems).toHaveBeenCalledTimes(1)
    expect(client.getQueryData(repairListKey)).toEqual(items)
    expect(client.getQueryData(otherListKey)).toEqual([])
})

test.each(['до', 'после'])(
    'новая работа открывается при возврате на вкладку %s ответа API',
    async (returnWhen) => {
        let resolveReply!: () => void
        const reply = new Promise<void>((resolve) => {
            resolveReply = resolve
        })
        const {request} = mockRepairCreation([], reply)
        const user = userEvent.setup()
        const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
        const success = vi.spyOn(toast, 'success')
        render(
            <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={['/catalogs?tab=repair-works']}>
                    <CatalogsPage />
                </MemoryRouter>
            </QueryClientProvider>,
        )
        await submitRepairWork(user)
        expect(request).toHaveBeenCalledTimes(1)
        const bearings = screen.getByRole('tab', {name: 'Подшипники'})
        const repairs = screen.getByRole('tab', {name: 'Рекомендации'})
        await user.click(bearings)
        if (returnWhen === 'до') await user.click(repairs)
        resolveReply()
        await waitFor(() => expect(success).toHaveBeenCalledWith('Ремонтная работа создана'))
        expect(bearings).toHaveAttribute('aria-selected', String(returnWhen === 'после'))
        if (returnWhen === 'после') await user.click(repairs)
        expect(await screen.findByRole('heading', {name: '7. Осмотреть муфту'})).toBeVisible()
    },
)

test.each([
    {catalog_id: 2, deleted_at: null, name: '7. Другой справочник'},
    {catalog_id: 3, deleted_at: '2026-12-01', name: '7. Осмотреть муфту'},
])('при создании работы не учитывается запись $name из каталога $catalog_id', async (row) => {
    mockRepairCreation([
        {
            ...row,
            id: 8,
            catalog_category_id: null,
            parent_id: 4,
            ciid: '7',
            path: '_ALL/' + row.name,
            order_index: 0,
            details: null,
        },
    ])
    render(
        <QueryClientProvider client={new QueryClient()}>
            <MemoryRouter initialEntries={['/catalogs?tab=repair-works']}>
                <CatalogsPage />
            </MemoryRouter>
        </QueryClientProvider>,
    )
    await submitRepairWork(userEvent.setup())
    expect(await screen.findByRole('heading', {name: '7. Осмотреть муфту'})).toBeVisible()
    expect(screen.getByRole('button', {name: '7. Осмотреть муфту'})).toHaveAttribute(
        'aria-current',
        'true',
    )
})

async function submitRepairWork(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', {name: 'Добавить ремонтную работу'}))
    fireEvent.change(screen.getByRole('textbox', {name: 'Код работы'}), {target: {value: '7'}})
    fireEvent.change(screen.getByRole('textbox', {name: 'Название работы'}), {
        target: {value: 'Осмотреть муфту'},
    })
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
}

function OtherSection() {
    const navigate = useNavigate()
    return (
        <button type="button" onClick={() => navigate(-1)}>
            Вернуться к работам
        </button>
    )
}

test.each(['до', 'после'])(
    'новая работа открывается после возврата из другого раздела %s ответа API',
    async (returnWhen) => {
        let resolveReply!: () => void
        mockRepairCreation(
            [],
            new Promise<void>((resolve) => {
                resolveReply = resolve
            }),
        )
        const user = userEvent.setup()
        const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
        const success = vi.spyOn(toast, 'success')
        render(
            <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={['/catalogs?tab=repair-works&node=1.2']}>
                    <Link to="/other">Другой раздел</Link>
                    <Routes>
                        <Route path="/catalogs" element={<CatalogsPage />} />
                        <Route path="/other" element={<OtherSection />} />
                    </Routes>
                </MemoryRouter>
            </QueryClientProvider>,
        )
        await submitRepairWork(user)
        await user.click(screen.getByRole('link', {name: 'Другой раздел'}))
        const back = screen.getByRole('button', {name: 'Вернуться к работам'})
        if (returnWhen === 'до') await user.click(back)
        resolveReply()
        await waitFor(() => expect(success).toHaveBeenCalledWith('Ремонтная работа создана'))
        if (returnWhen === 'после') await user.click(back)
        expect(await screen.findByRole('heading', {name: '7. Осмотреть муфту'})).toBeVisible()
    },
)

test('ответ на сохранение из предыдущей сессии не попадает в кэш другого пользователя', async () => {
    let resolveReply!: () => void
    const items: CatalogItem[] = []
    mockRepairCreation(
        items,
        new Promise<void>((resolve) => {
            resolveReply = resolve
        }),
    )
    useSessionStore.setState({user: {id: 1, login: 'first', name: 'Первый пользователь'}})
    const client = new QueryClient()
    const user = userEvent.setup()
    const view = render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={['/catalogs?tab=repair-works']}>
                <CatalogsPage />
            </MemoryRouter>
        </QueryClientProvider>,
    )
    await submitRepairWork(user)
    view.unmount()
    client.clear()
    useSessionStore.setState({user: {id: 2, login: 'second', name: 'Второй пользователь'}})
    const itemsKey = queryKeys.catalogs.itemsByCatalogs([3, 8])
    client.setQueryData(itemsKey, [])
    const success = vi.spyOn(toast, 'success')

    await act(async () => resolveReply())

    expect(items).toHaveLength(1)
    expect(client.getQueryData(itemsKey)).toEqual([])
    expect(success).not.toHaveBeenCalled()
})

test.each(['успех', 'отказ', 'чужой код'])(
    'удаление работы после подтверждения — %s',
    async (mode) => {
        const work: CatalogItem = {
            id: 31,
            catalog_id: 3,
            catalog_category_id: null,
            parent_id: 4,
            name: '1. Осмотреть опору',
            ciid: '1',
            path: '1',
            order_index: 0,
            deleted_at: null,
            details: null,
        }
        const next = {...work, id: 32, ciid: '2', name: '2. Проверить зазор'}
        const items = [work, next]
        const {request} = mockRepairCreation(items)
        request.mockImplementation(async (command, parse) => {
            if (command.method === apiMethods.getCapabilities)
                return parse({
                    repairWorkExpectedName: true,
                    methods: {[apiMethods.deleteRepairWork]: true},
                })
            if (mode === 'отказ') throw new Error('REPAIR_WORK_REFERENCED')
            if (mode === 'успех') items.shift()
            return parse({catalogItemId: 31, code: mode === 'чужой код' ? '2' : '1', deleted: true})
        })
        const error = vi.spyOn(toast, 'error')
        const user = userEvent.setup()
        const client = new QueryClient()
        const key = queryKeys.catalogs.itemsByCatalogs([3])
        client.setQueryData(key, [...items])
        render(
            <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={['/catalogs?tab=repair-works&node=1']}>
                    <CatalogsPage />
                </MemoryRouter>
            </QueryClientProvider>,
        )
        const remove = await screen.findByRole('button', {name: 'Удалить ремонтную работу'})
        await waitFor(() => expect(remove).toBeEnabled())
        expect(screen.getByRole('textbox', {name: 'Код работы'})).toHaveAttribute('readonly')
        await user.click(remove)
        await user.click(screen.getByRole('button', {name: 'Нет'}))
        expect(request.mock.calls.every(([cmd]) => cmd.method === apiMethods.getCapabilities)).toBe(
            true,
        )
        await user.click(remove)
        await user.click(screen.getByRole('button', {name: 'Да'}))
        expect(request).toHaveBeenCalledWith(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.deleteRepairWork,
                data: {catalogItemId: 31, expectedCode: '1', expectedName: work.name},
            },
            expect.any(Function),
        )
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(error).toHaveBeenCalledTimes(mode === 'успех' ? 0 : 1)
        expect(await screen.findByRole('heading', {name: items[0]!.name})).toBeVisible()
        expect(client.getQueryData(key)).toEqual(items)
        expect(client.getQueryData(queryKeys.catalogs.itemsByCatalogs([3, 8]))).toEqual(items)
    },
)

async function openBranch(mode: string) {
    const prefix = mode === 'точка' ? '1.4.' : '1.4'
    const codes = [prefix, '1.4.2', '1.40', '1.40.1', '1.50', '2.1']
    const items: CatalogItem[] = codes.map((ciid, i) => ({
        ciid,
        id: 31 + i,
        catalog_id: 3,
        parent_id: 4,
        catalog_category_id: null,
        name: ciid + ' Осмотр',
        path: null,
        order_index: i,
        deleted_at: null,
        details: null,
    }))
    const expectedWorks = items
        .filter((row) => row.ciid!.startsWith(prefix))
        .map(({id, ciid, name}) => ({id, ciid, name}))
    const {request} = mockRepairCreation(items)
    const success = vi.spyOn(toast, 'success')
    const error = vi.spyOn(toast, 'error')
    const user = userEvent.setup()
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    const key = queryKeys.catalogs.itemsByCatalogs([3])
    client.setQueryData(key, [...items])
    request.mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.getCapabilities)
            return parse({
                methods: {
                    [apiMethods.deleteRepairWork]: true,
                    [apiMethods.deleteRepairWorkBranch]: mode !== 'старый сервер',
                },
            })
        if (mode === 'занята') throw new Error('REPAIR_WORK_REFERENCED')
        if (mode === 'конфликт') {
            items[0] = {...items[0]!, name: '1.4. Изменено на сервере'}
            throw new Error('REPAIR_WORK_STALE')
        }
        const deletedIds = expectedWorks.map((w) => w.id).reverse()
        if (mode === 'неполный ответ') deletedIds.pop()
        else items.splice(0, deletedIds.length)
        return parse({
            catalogItemId: 31,
            code: prefix,
            deleted: true,
            deletedIds,
            refreshPublished: true,
        })
    })
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter
                initialEntries={[
                    '/catalogs?tab=repair-works&node=' +
                        (mode === 'виртуальный узел' ? '2' : prefix),
                ]}
            >
                <CatalogsPage />
            </MemoryRouter>
        </QueryClientProvider>,
    )
    const remove = await screen.findByRole('button', {name: 'Удалить ремонтную работу'})
    return {user, request, remove, client, key, success, error, prefix, expectedWorks, items}
}

test.each(['старый сервер', 'виртуальный узел'])('удаление ветки недоступно — %s', async (mode) => {
    const {remove} = await openBranch(mode)
    await screen.findByRole('region', {name: 'Свойства записи справочника'})
    expect(remove).toBeDisabled()
})

async function deleteBranch(mode: string) {
    const {user, request, remove, client, key, success, error, prefix, expectedWorks, items} =
        await openBranch(mode)
    await waitFor(() => expect(remove).toBeEnabled())
    const title = screen.getByRole('textbox', {name: 'Название работы'})
    fireEvent.change(title, {target: {value: 'Мой черновик'}})
    await user.click(remove)
    expect(screen.getByRole('dialog')).toHaveTextContent('1.4.2')
    await user.click(screen.getByRole('button', {name: 'Нет'}))
    expect(request.mock.calls.every(([cmd]) => cmd.method === apiMethods.getCapabilities)).toBe(
        true,
    )
    await user.click(remove)
    await user.click(screen.getByRole('button', {name: 'Да'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(
        request.mock.calls
            .map(([cmd]) => cmd)
            .filter((cmd) => cmd.method !== apiMethods.getCapabilities),
    ).toEqual([
        {
            iface: apiIfaces.diaes,
            method: apiMethods.deleteRepairWorkBranch,
            data: {catalogItemId: 31, expectedCode: prefix, expectedWorks},
        },
    ])
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    expect(client.getQueryData(queryKeys.catalogs.itemsByCatalogs([3, 8]))).toEqual(items)
    return {title, error, success, items, client, key}
}
test.each(['конфликт', 'неполный ответ', 'занята'])(
    'отказ при удалении ветки сохраняет ввод — %s',
    async (mode) => {
        const {title, error, success} = await deleteBranch(mode)
        expect(success).not.toHaveBeenCalled()
        expect(error).toHaveBeenCalledTimes(1)
        if (mode === 'конфликт')
            await screen.findByRole('heading', {name: '1.4. Изменено на сервере'})
        expect(screen.getByRole('button', {name: 'Отмена'})).toBeEnabled()
        expect(title).toHaveValue('Мой черновик')
        fireEvent.click(screen.getByRole('button', {name: 'Отмена'}))
        expect(title).toHaveValue(mode === 'конфликт' ? 'Изменено на сервере' : '1.4 Осмотр')
    },
)
test.each([
    ['успех', '1.50'],
    ['точка', '1.40'],
])('удаление по префиксу из рекомендаций — %s', async (mode, next) => {
    const {items, client, key} = await deleteBranch(mode)
    expect(client.getQueryData(key)).toEqual(items)
    expect(items[0]!.ciid).toBe(next)
    expect(await screen.findByRole('textbox', {name: 'Код работы'})).toHaveValue(next)
})
