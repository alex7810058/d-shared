import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider, useLocation} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import type {CatalogCategory, CatalogItemBase} from '@/entities/catalog'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

import {CatalogsPage} from './CatalogsPage'

const row = {catalog_id: 1, path: null, ciid: null, order_index: 0, deleted_at: null}
const firms = [
    {...row, id: 10, parent_id: null, name: 'Фирма А'},
    {...row, id: 20, parent_id: null, name: 'Фирма Б'},
    {...row, id: 30, parent_id: null, name: 'Фирма В'},
]
const firmsWithCoefficients = [
    ...firms,
    {...row, id: 40, parent_id: null, name: 'Фирма Г_coef'},
    {...row, id: 50, parent_id: null, name: 'Фирма Д_coef'},
    {...row, id: 45, parent_id: 40, name: 'Вложенная папка'},
]

function model(id: number, parent_id: number, name: string, details: CatalogItemBase['details']) {
    return {...row, id, parent_id, name, details}
}

const originalModels = [
    model(11, 10, 'А-100', {kind: 'rolling', d_in_mm: 10}),
    model(12, 10, 'А-200', {kind: 'slide', d_shaft_mm: 20}),
    model(13, 10, 'А-служебная', {}),
    model(21, 20, 'Б-100 старый', {d_in_mm: 15}),
    model(22, 20, 'Б-200', {kind: 'slide', d_shaft_mm: 25}),
    model(31, 30, 'В-100', {kind: 'rolling', d_in_mm: 12}),
]
const routers: ReturnType<typeof createMemoryRouter>[] = []

afterEach(() => {
    for (const router of routers.splice(0)) router.dispose()
    vi.restoreAllMocks()
    queryClient.clear()
    localStorage.clear()
})

function CurrentAddress() {
    const {search} = useLocation()
    return <output aria-label="Адрес записи">{new URLSearchParams(search).get('node')}</output>
}

async function setup({
    initialAddress = '/catalogs',
    failure,
    listFailure,
    firmListFailure,
    initialModels = originalModels,
    initialModelRead,
    initialFirms = firms,
    refresh,
    fullCreateResponse = false,
    firmCreateResponse = (created) => created,
    readCreatedFirms,
}: {
    initialAddress?: string
    failure?: string
    listFailure?: string
    firmListFailure?: Error
    initialModels?: CatalogItemBase[]
    initialModelRead?: Promise<void>
    initialFirms?: CatalogCategory[]
    refresh?: Promise<void>
    fullCreateResponse?: boolean
    firmCreateResponse?: (created: CatalogCategory) => unknown
    readCreatedFirms?: (created: CatalogCategory) => Promise<CatalogCategory[]>
} = {}) {
    let models = initialModels
    let createdFirm: CatalogCategory | undefined
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.iface === apiIfaces.catalog)
            return parse([
                {
                    id: 1,
                    type: 'bearing',
                    name: null,
                    description: null,
                    cid: null,
                    is_editable_by_user: true,
                },
            ])
        if (command.iface === apiIfaces.catalogCategory && command.method === apiMethods.getList) {
            if (!createdFirm) {
                if (firmListFailure) throw firmListFailure
                return parse(initialFirms)
            }
            return parse(
                readCreatedFirms
                    ? await readCreatedFirms(createdFirm)
                    : [...initialFirms, createdFirm],
            )
        }
        if (command.iface === apiIfaces.catalogCategory && command.method === apiMethods.create) {
            const data = command.data as Pick<CatalogCategory, 'name' | 'catalog_id' | 'parent_id'>
            createdFirm = {...row, ...data, id: 43}
            return parse(firmCreateResponse(createdFirm))
        }
        if (command.iface === apiIfaces.catalogItemBase) {
            if (listFailure) throw new Error(listFailure)
            await (models === initialModels ? initialModelRead : refresh)
            return parse(models)
        }
        if (command.iface === apiIfaces.catalogItem && command.method === apiMethods.create) {
            if (failure) throw new Error(failure)
            const data = command.data as Pick<
                CatalogItemBase,
                'name' | 'parent_id' | 'details' | 'ciid'
            >
            if (data.details === null) {
                const created = {...row, ...data, id: 44}
                models = [...models, created]
                return parse(created)
            }
            const created = {...row, ...data, id: 42}
            const other = {...created, id: 41, details: {kind: 'slide', d_shaft_mm: '10'}}
            models = [...models, other, created]
            return parse(fullCreateResponse ? {...created, catalog_category_id: null} : {id: '42'})
        }
        throw new Error(`Неожиданный запрос ${command.iface}.${command.method}`)
    })
    const user = userEvent.setup()
    const router = createMemoryRouter(
        [
            {
                path: '/catalogs',
                element: (
                    <>
                        <CatalogsPage />
                        <CurrentAddress />
                    </>
                ),
            },
        ],
        {initialEntries: [initialAddress]},
    )
    routers.push(router)
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
    const tree = within(screen.getByRole('complementary', {name: 'Дерево справочника'}))
    if (firmListFailure || initialModelRead)
        await tree.findByRole('button', {name: 'Добавить в справочник подшипников'})
    else await tree.findByRole('button', {name: 'Фирма А'})
    const kind = () => within(tree.getByRole('tablist', {name: 'Класс подшипников'}))
    const chooseKind = (name: string) => {
        fireEvent.mouseDown(kind().getByRole('tab', {name}), {button: 0})
    }
    const search = tree.getByRole('textbox', {name: 'Поиск по справочнику'})
    return {user, tree, kind, chooseKind, search, request, router}
}

const creation = () => within(screen.getByRole('region', {name: 'Создание записи справочника'}))

async function openBearingCreation({
    user,
    tree,
}: Pick<Awaited<ReturnType<typeof setup>>, 'user' | 'tree'>) {
    await user.click(tree.getByRole('button', {name: 'Добавить в справочник подшипников'}))
    await user.click(screen.getByRole('button', {name: 'Добавить подшипник'}))
    return creation()
}

async function changeFirm(
    user: ReturnType<typeof userEvent.setup>,
    form: ReturnType<typeof creation>,
    name: string,
) {
    const field = form.getByRole('combobox', {name: 'Фирма'})
    field.focus()
    await user.keyboard('{Enter}')
    screen.getByRole('option', {name}).focus()
    await user.keyboard('{Enter}')
    expect(field).toHaveTextContent(name)
}

test('обычное создание переносит геометрию старой модели в контекстную фирму', async () => {
    const {user, tree, request} = await setup({
        initialAddress: '/catalogs?node=21',
        initialModels: [
            model(21, 20, 'Б-100 старый', {
                d_in_mm: 0,
                d_out_mm: '15.5',
                d_roller_mm: '1e999',
                rollers_cnt: true,
                contact_angle_deg: 'не число',
                d_shaft_mm: 70,
                type_id: 29,
                private_note: 'Служебный ключ',
            }),
            {...model(29, 20, 'Исходный вид', null), ciid: '1_type'},
        ],
    })
    fireEvent.contextMenu(tree.getByRole('button', {name: 'Фирма А'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить подшипник'}))
    const form = creation()
    const name = form.getByRole('textbox', {name: 'Название'})
    expect(name).toHaveValue('')
    const header = form.getByRole('heading', {name: 'Новый подшипник'}).closest('header')
    expect(header).toContainElement(form.getByRole('button', {name: 'Создать'}))
    expect(
        tree.getByRole('button', {name: 'Фирма А'}).closest('[data-slot="scroll-area-viewport"]'),
    ).toBeInTheDocument()
    const viewport = name.closest('[data-slot="scroll-area-viewport"]')
    expect(viewport).toBeInTheDocument()
    expect(viewport).not.toContainElement(header)
    expect(form.getByText('Подшипник качения')).toAppearBefore(name)
    expect(form.queryByRole('combobox', {name: 'Вид подшипника'})).not.toBeInTheDocument()
    expect(form.getByRole('combobox', {name: 'Фирма'})).toHaveTextContent('Фирма А')
    expect(form.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})).toHaveValue(0)
    expect(form.getByRole('spinbutton', {name: 'Внешний диаметр, мм'})).toHaveValue(15.5)
    for (const field of ['Диаметр тел качения, мм', 'Число тел качения, шт', 'Угол с опорой, град'])
        expect(form.getByRole('spinbutton', {name: field})).toHaveValue(null)

    await changeFirm(user, form, 'Фирма В')
    expect(form.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})).toHaveValue(0)
    expect(form.getByRole('spinbutton', {name: 'Внешний диаметр, мм'})).toHaveValue(15.5)
    fireEvent.change(name, {target: {value: 'Новая модель качения'}})
    await user.click(form.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('heading', {name: 'Новая модель качения'})).toBeVisible()
    expect(screen.getByText('Записан пользователем')).toBeVisible()
    expect(await screen.findByText('Подшипник добавлен')).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: {
                catalog_id: 1,
                ciid: expect.any(String),
                parent_id: 30,
                name: 'Новая модель качения',
                details: {
                    kind: 'rolling',
                    userDefined: true,
                    type_id: null,
                    d_in_mm: '0',
                    d_out_mm: '15.5',
                    d_roller_mm: '',
                    rollers_cnt: '',
                    contact_angle_deg: '',
                },
            },
        }),
        expect.any(Function),
    )
})

test('обычное создание из модели в папке привязывает новую модель к фирме и сохраняет вид', async () => {
    const page = await setup({
        initialAddress: '/catalogs?node=47',
        initialFirms: firmsWithCoefficients,
        initialModels: [
            model(47, 45, 'Г-100', {kind: 'rolling', d_in_mm: 0.25, type_id: 46}),
            model(46, 45, 'Вложенный вид', null),
        ],
    })
    const form = await openBearingCreation(page)
    expect(form.getByRole('combobox', {name: 'Фирма'})).toHaveTextContent('Фирма Г_coef')
    expect(form.getByRole('combobox', {name: 'Вид'})).toHaveTextContent('Вложенный вид')
    expect(form.queryByRole('combobox', {name: 'Папка'})).not.toBeInTheDocument()
    expect(form.getByRole('spinbutton', {name: 'Коэффициент внутреннего кольца'})).toHaveValue(0.25)
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Г-200'},
    })
    await page.user.click(form.getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(screen.getByLabelText('Адрес записи')).toHaveTextContent(/^42$/))
    expect(await screen.findByRole('heading', {name: 'Г-200'})).toBeVisible()
    expect(page.request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: expect.objectContaining({
                parent_id: 40,
                name: 'Г-200',
                details: expect.objectContaining({type_id: '46'}),
            }),
        }),
        expect.any(Function),
    )
})

test.each([
    {source: 'bearing-folder:10', label: 'без выбранной модели'},
    {source: '12', label: 'с моделью другого класса'},
])('обычное создание открывает пустые поля $label', async ({source}) => {
    const {user, tree, chooseKind} = await setup({initialAddress: `/catalogs?node=${source}`})
    chooseKind('Качения')
    await user.click(tree.getByRole('button', {name: 'Добавить в справочник подшипников'}))
    await user.click(screen.getByRole('button', {name: 'Добавить подшипник'}))
    const form = creation()
    expect(form.getByRole('textbox', {name: 'Название'})).toHaveValue('')
    expect(form.getByRole('combobox', {name: 'Фирма'})).toHaveTextContent('Фирма А')
    for (const field of form.getAllByRole('spinbutton')) expect(field).toHaveValue(null)
})

test('повторное открытие после смены класса подставляет параметры выбранной модели', async () => {
    const {user, tree, chooseKind} = await setup({initialAddress: '/catalogs?node=12'})
    chooseKind('Качения')
    const rollingForm = await openBearingCreation({user, tree})
    expect(rollingForm.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})).toHaveValue(null)
    chooseKind('Скольжения')
    const slideForm = await openBearingCreation({user, tree})
    expect(slideForm.getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toHaveValue(20)
    fireEvent.change(slideForm.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Черновик'},
    })
    const sameForm = await openBearingCreation({user, tree})
    expect(sameForm.getByRole('textbox', {name: 'Название'})).toHaveValue('Черновик')
})

test('сохранение модели прежнего класса не закрывает новый черновик', async () => {
    let finishRefresh: () => void = () => {}
    const refresh = new Promise<void>((resolve) => {
        finishRefresh = resolve
    })
    const page = await setup({initialAddress: '/catalogs?node=12', refresh})
    const slideForm = await openBearingCreation(page)
    fireEvent.change(slideForm.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Первый черновик'},
    })
    await page.user.click(slideForm.getByRole('button', {name: 'Создать'}))
    await waitFor(() =>
        expect(
            page.request.mock.calls.filter(
                ([command]) => command.iface === apiIfaces.catalogItemBase,
            ),
        ).toHaveLength(2),
    )
    page.chooseKind('Качения')
    const rollingForm = await openBearingCreation(page)
    fireEvent.change(rollingForm.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Второй черновик'},
    })
    finishRefresh()
    await waitFor(() => expect(queryClient.isMutating()).toBe(0))
    expect(creation().getByRole('textbox', {name: 'Название'})).toHaveValue('Второй черновик')
    expect(screen.getByLabelText('Адрес записи')).toHaveTextContent(/^12$/)
})

test.each([
    {source: '11', target: 'Фирма Д_coef'},
    {source: '41', target: 'Фирма А'},
])('обычное создание не смешивает режимы у фирмы $target', async ({source, target}) => {
    const {user, tree} = await setup({
        initialAddress: `/catalogs?node=${source}`,
        initialFirms: firmsWithCoefficients,
        initialModels: [...originalModels, model(41, 45, 'Г-100', {d_in_mm: 0.25, rollers_cnt: 7})],
    })
    fireEvent.contextMenu(tree.getByRole('button', {name: target}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить подшипник'}))
    const form = creation()
    expect(form.getByRole('combobox', {name: 'Фирма'})).toHaveTextContent(target)
    for (const field of form.getAllByRole('spinbutton')) expect(field).toHaveValue(null)
})

test('при копировании в первую модель другой фирмы не переносит размеры в коэффициенты', async () => {
    const {user, tree, search, request} = await setup({
        initialFirms: firmsWithCoefficients,
        initialModels: [
            model(11, 10, 'А-100', {
                kind: 'rolling',
                userDefined: false,
                d_in_mm: 25,
                rollers_cnt: 7,
            }),
        ],
    })
    fireEvent.change(search, {target: {value: 'А-100'}})
    fireEvent.contextMenu(tree.getByRole('button', {name: 'А-100'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Создать по примеру'}))
    const form = creation()
    expect(form.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})).toHaveValue(25)
    await changeFirm(user, form, 'Фирма Д_coef')
    for (const field of form.getAllByRole('spinbutton')) expect(field).toHaveValue(null)
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {target: {value: 'Д-100'}})
    await user.click(form.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('heading', {name: 'Д-100'})).toBeVisible()
    expect(screen.getByText('Записан пользователем')).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: expect.objectContaining({
                parent_id: 50,
                details: expect.objectContaining({d_in_mm: '', rollers_cnt: '', userDefined: true}),
            }),
        }),
        expect.any(Function),
    )
})

test('однократно переносит коэффициенты и очищает их при смене режима фирмы', async () => {
    const {user, tree} = await setup({
        initialAddress: '/catalogs?node=41',
        initialFirms: firmsWithCoefficients,
        initialModels: [
            ...originalModels,
            model(41, 45, 'Г-100', {
                d_in_mm: 0,
                d_out_mm: 0.4,
                d_roller_mm: 0.6,
                contact_angle_deg: 2.1,
                rollers_cnt: 7,
            }),
        ],
    })
    fireEvent.contextMenu(tree.getByRole('button', {name: 'Фирма Д_coef'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить подшипник'}))
    const form = creation()
    const firm = form.getByRole('combobox', {name: 'Фирма'})
    const name = form.getByRole('textbox', {name: 'Название'})
    expect(name).toHaveValue('')
    expect(firm).toHaveTextContent('Фирма Д_coef')
    expect(form.getByRole('spinbutton', {name: 'Коэффициент внутреннего кольца'})).toHaveValue(0)
    expect(form.getByRole('spinbutton', {name: 'Коэффициент сепаратора'})).toHaveValue(2.1)
    fireEvent.change(name, {target: {value: 'Черновик'}})
    fireEvent.change(form.getByRole('spinbutton', {name: 'Коэффициент сепаратора'}), {
        target: {value: '3.2'},
    })

    await changeFirm(user, form, 'Фирма Г_coef')
    expect(form.getByRole('spinbutton', {name: 'Коэффициент внутреннего кольца'})).toHaveValue(0)
    expect(form.getByRole('spinbutton', {name: 'Коэффициент сепаратора'})).toHaveValue(3.2)
    await changeFirm(user, form, 'Фирма А')
    expect(form.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})).toBeVisible()
    for (const field of form.getAllByRole('spinbutton')) expect(field).toHaveValue(null)
    expect(name).toHaveValue('Черновик')
    await changeFirm(user, form, 'Фирма Д_coef')
    expect(form.getByRole('spinbutton', {name: 'Коэффициент внутреннего кольца'})).toHaveValue(null)
    expect(name).toHaveValue('Черновик')
})

test('обычное создание переносит параметры скольжения между фирмами с разными суффиксами', async () => {
    const {user, tree, request} = await setup({
        initialAddress: '/catalogs?node=12',
        initialFirms: firmsWithCoefficients,
        initialModels: [
            model(12, 10, 'А-200', {
                kind: 'slide',
                d_shaft_mm: 0,
                journal_pad_cnt: 3,
                radial_clearance_mm: '0.2',
                thrust_pad_cnt: 0,
                axial_clearance_mm: 0.3,
                journal_pad_width_mm: 12,
            }),
        ],
    })
    fireEvent.contextMenu(tree.getByRole('button', {name: 'Фирма Г_coef'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить подшипник'}))
    const form = creation()
    const name = form.getByRole('textbox', {name: 'Название'})
    expect(name).toHaveValue('')
    expect(form.getByRole('combobox', {name: 'Фирма'})).toHaveTextContent('Фирма Г_coef')
    expect(form.getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toHaveValue(0)
    await changeFirm(user, form, 'Фирма Б')
    expect(form.getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toHaveValue(0)
    fireEvent.change(name, {target: {value: 'Новая модель скольжения'}})
    await user.click(form.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('heading', {name: 'Новая модель скольжения'})).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: {
                catalog_id: 1,
                ciid: expect.any(String),
                parent_id: 20,
                name: 'Новая модель скольжения',
                details: {
                    kind: 'slide',
                    userDefined: true,
                    type_id: null,
                    d_shaft_mm: '0',
                    journal_pad_cnt: '3',
                    radial_clearance_mm: '0.2',
                    thrust_pad_cnt: '0',
                    axial_clearance_mm: '0.3',
                },
            },
        }),
        expect.any(Function),
    )
})

test('явное создание по примеру сохраняет дополнительные параметры скольжения', async () => {
    const {user, tree, search, request} = await setup({
        initialAddress: '/catalogs?node=12',
        initialModels: [
            model(12, 10, 'А-200', {
                kind: 'slide',
                d_shaft_mm: 20,
                journal_pad_width_mm: 12,
            }),
        ],
    })
    fireEvent.change(search, {target: {value: 'А-200'}})
    fireEvent.contextMenu(tree.getByRole('button', {name: 'А-200'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Создать по примеру'}))
    const form = creation()
    const name = form.getByRole('textbox', {name: 'Название'})
    expect(name).toHaveValue('')
    expect(form.getByText('Подшипник скольжения')).toAppearBefore(name)
    expect(form.queryByRole('combobox', {name: 'Вид подшипника'})).not.toBeInTheDocument()
    expect(form.getByRole('combobox', {name: 'Фирма'})).toHaveTextContent('Фирма А')
    expect(form.getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toHaveValue(20)
    fireEvent.change(name, {target: {value: 'Копия модели'}})
    await user.click(form.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('heading', {name: 'Копия модели'})).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: expect.objectContaining({
                details: expect.objectContaining({
                    kind: 'slide',
                    userDefined: true,
                    d_shaft_mm: '20',
                    journal_pad_width_mm: 12,
                }),
            }),
        }),
        expect.any(Function),
    )
})

test.each([
    {listFailure: 'Список моделей недоступен', disabled: true},
    {listFailure: undefined, disabled: false},
])(
    'создание модели доступно только после загрузки списка (ошибка: $disabled)',
    async ({listFailure, disabled}) => {
        if (listFailure) vi.spyOn(console, 'error').mockImplementation(() => {})
        const {user, tree} = await setup({listFailure, initialModels: []})
        await user.click(tree.getByRole('button', {name: 'Добавить в справочник подшипников'}))
        const addMenu = within(
            screen.getByRole('dialog', {name: 'Добавить в справочник подшипников'}),
        )
        expect(addMenu.getByRole('button', {name: 'Добавить фирму'})).toBeEnabled()
        const addModel = addMenu.getByRole('button', {name: 'Добавить подшипник'})
        expect(addModel.hasAttribute('disabled')).toBe(disabled)
        await user.keyboard('{Escape}')
        fireEvent.contextMenu(tree.getByRole('button', {name: 'Фирма А'}))
        const contextMenu = within(await screen.findByRole('menu'))
        expect(contextMenu.getByRole('menuitem', {name: 'Редактировать'})).not.toHaveAttribute(
            'aria-disabled',
        )
        const addFirmModel = contextMenu.getByRole('menuitem', {name: 'Добавить подшипник'})
        expect(addFirmModel.getAttribute('aria-disabled')).toBe(disabled ? 'true' : null)
    },
)

test('общий класс работает во всех фирмах и ограничивает поиск по маркировке', async () => {
    const {user, tree, kind, chooseKind, search} = await setup()
    expect(kind().getByRole('tab', {name: 'Качения'})).toHaveAttribute('aria-selected', 'true')
    fireEvent.change(search, {target: {value: '100'}})
    for (const name of ['А-100', 'Б-100 старый', 'В-100'])
        expect(tree.getByRole('button', {name})).toBeVisible()

    chooseKind('Скольжения')
    expect(search).toHaveValue('100')
    expect(tree.getByText('Ничего не найдено.')).toBeVisible()
    expect(tree.queryByRole('button', {name: 'Б-100 старый'})).not.toBeInTheDocument()
    await user.clear(search)
    expect(tree.getByRole('button', {name: 'Фирма В'})).toBeVisible()
    expect(tree.queryByRole('button', {name: 'А-служебная'})).not.toBeInTheDocument()
    await user.click(tree.getByRole('button', {name: 'Фирма А'}))
    expect(screen.getByText('Подшипников этой фирмы').nextElementSibling).toHaveTextContent(/^1$/)

    fireEvent.change(search, {target: {value: '200'}})
    for (const name of ['А-200', 'Б-200']) expect(tree.getByRole('button', {name})).toBeVisible()
    expect(tree.queryByRole('button', {name: 'А-100'})).not.toBeInTheDocument()
    fireEvent.change(search, {target: {value: 'Фирма А'}})
    expect(tree.getByRole('button', {name: 'А-200'})).toBeVisible()
    expect(tree.queryByRole('button', {name: 'А-100'})).not.toBeInTheDocument()
    fireEvent.change(search, {target: {value: 'Фирма В'}})
    expect(tree.getByRole('button', {name: 'Фирма В'})).toBeVisible()
    expect(tree.getByText('По этому запросу нет моделей выбранного класса.')).toBeVisible()
    expect(screen.getByRole('definition')).toHaveTextContent(/^0$/)
    await user.clear(search)
    chooseKind('Качения')
    fireEvent.change(search, {target: {value: 'служебная'}})
    expect(tree.getByText('Ничего не найдено.')).toBeVisible()
})

test.each([
    {
        className: 'Качения',
        visible: 'Вложенная модель качения',
        hidden: 'Вложенная модель скольжения',
    },
    {
        className: 'Скольжения',
        visible: 'Вложенная модель скольжения',
        hidden: 'Вложенная модель качения',
    },
])(
    'различает отфильтрованные модели и общее количество фирмы в классе $className',
    async ({className, visible, hidden}) => {
        const deleted_at = '2026-11-19T00:00:00Z'
        const {user, tree, chooseKind, search} = await setup({
            initialFirms: [
                ...firms,
                {...row, id: 14, parent_id: 10, name: 'Папка фирмы'},
                {...row, id: 15, parent_id: 10, name: 'Удалённая папка', deleted_at},
            ],
            initialModels: [
                ...originalModels,
                {...model(16, 14, 'Вложенный вид', null), ciid: '1_type'},
                model(17, 14, 'Вложенная модель качения', {kind: 'rolling', d_in_mm: 15}),
                model(18, 16, 'Вложенная модель скольжения', {kind: 'slide', d_shaft_mm: 11}),
                model(19, 10, 'Служебная запись без характеристик', null),
                {...model(24, 10, 'Удалённая модель', {d_in_mm: 19}), deleted_at},
                model(25, 15, 'Модель в удалённой папке', {d_in_mm: 12}),
                {...model(26, 10, 'Удалённый вид', null), ciid: '1_deleted_type', deleted_at},
                model(27, 26, 'Модель удалённого вида', {d_in_mm: 18}),
            ],
        })
        await user.click(tree.getByRole('button', {name: 'Фирма А'}))
        const card = within(screen.getByRole('region', {name: 'Свойства записи справочника'}))
        expect(tree.queryByRole('button', {name: visible})).not.toBeInTheDocument()
        expect.soft(card.getByRole('definition')).toHaveTextContent(/^2$/)

        chooseKind(className)
        fireEvent.change(search, {target: {value: 'Вложенная модель'}})
        expect(tree.getByRole('button', {name: visible})).toBeVisible()
        expect(tree.queryByRole('button', {name: hidden})).not.toBeInTheDocument()
        expect.soft(card.getByRole('definition')).toHaveTextContent(/^1$/)

        await user.click(tree.getByRole('button', {name: 'Удалить выбранную запись'}))
        const dialog = screen.getByRole('dialog', {name: 'Удалить фирму'})
        expect
            .soft(dialog)
            .toHaveAccessibleDescription('Удалить фирму «Фирма А»? Подшипников этой фирмы — 4.')
    },
)

test('карточка фирмы показывает её виды и позволяет добавить вид без создания модели', async () => {
    const {user, tree, request, chooseKind, search} = await setup({
        initialFirms: [...firms, {...row, id: 14, parent_id: 10, name: 'Папка фирмы'}],
        initialModels: [
            ...originalModels,
            model(16, 10, 'Вид без моделей', null),
            {...model(17, 14, 'Вложенный вид', null), ciid: '1_nested_type'},
            {...model(18, 20, 'Вид другой фирмы', null), ciid: '1_other_type'},
            {
                ...model(19, 10, 'Удалённый вид', null),
                ciid: '1_deleted_type',
                deleted_at: '2026-11-19T00:00:00Z',
            },
            model(24, 10, 'Служебная запись', {}),
        ],
    })
    await user.click(tree.getByRole('button', {name: 'Фирма А'}))
    const types = within(screen.getByRole('region', {name: 'Виды подшипников'}))
    expect(types.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        'Вид без моделей',
        'Вложенный вид',
    ])
    chooseKind('Скольжения')
    expect(types.getByText('Вид без моделей')).toBeVisible()
    expect(tree.queryByText('Вид без моделей')).not.toBeInTheDocument()

    await user.click(types.getByRole('button', {name: 'Добавить вид'}))
    const dialog = within(screen.getByRole('dialog', {name: 'Добавить вид'}))
    const name = dialog.getByRole('textbox', {name: 'Название'})
    await user.type(name, '  вИД без моделей  ')
    await user.click(dialog.getByRole('button', {name: 'Сохранить'}))
    expect(request).not.toHaveBeenCalledWith(
        expect.objectContaining({iface: apiIfaces.catalogItem, method: apiMethods.create}),
        expect.any(Function),
    )
    await user.clear(name)
    await user.type(name, '  Новый вид  ')
    await user.click(dialog.getByRole('button', {name: 'Сохранить'}))

    expect(await types.findByText('Новый вид')).toBeVisible()
    expect(screen.getByRole('definition')).toHaveTextContent(/^1$/)
    expect(tree.queryByText('Новый вид')).not.toBeInTheDocument()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: expect.objectContaining({name: 'Новый вид', parent_id: 10, details: null}),
        }),
        expect.any(Function),
    )
    fireEvent.change(search, {target: {value: 'А-200'}})
    await user.click(tree.getByRole('button', {name: 'А-200'}))
    const field = await screen.findByRole('combobox', {name: /^Вид$/})
    field.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('option', {name: 'Новый вид'})).toBeVisible()
})

test.each([
    {
        listFailure: 'Список моделей недоступен',
        count: 'Пока недоступно',
        description: /Число подшипников этой фирмы пока недоступно/,
    },
    {listFailure: undefined, count: '0', description: /Подшипников этой фирмы — 0\./},
])(
    'показывает число моделей фирмы «$count» в карточке и подтверждении',
    async ({listFailure, count, description}) => {
        if (listFailure) vi.spyOn(console, 'error').mockImplementation(() => {})
        const {user, tree} = await setup({listFailure, initialModels: []})
        await user.click(tree.getByRole('button', {name: 'Фирма А'}))
        const card = within(screen.getByRole('region', {name: 'Свойства записи справочника'}))
        expect(card.getByText('Подшипников этой фирмы')).toBeVisible()
        expect.soft(card.getByRole('definition')).toHaveTextContent(count)

        await user.click(tree.getByRole('button', {name: 'Удалить выбранную запись'}))
        const dialog = screen.getByRole('dialog', {name: 'Удалить фирму'})
        expect(dialog).toHaveAccessibleDescription(description)
        expect(within(dialog).getByRole('button', {name: 'Удалить'})).toBeEnabled()
    },
)

test.each([
    {text: 'А-200', duringRefresh: 'А-200', expected: '', name: 'Новая модель'},
    {text: 'Старый поиск', duringRefresh: 'А-200', expected: 'А-200', name: 'А-200 новая'},
])(
    'после создания $name сохраняет только совместимый поиск и открывает точный ID',
    async ({text, duringRefresh, expected, name}) => {
        let finishRefresh: () => void = () => {}
        const refresh = new Promise<void>((resolve) => {
            finishRefresh = resolve
        })
        const {user, tree, kind, chooseKind, search, request} = await setup({
            initialAddress: '/catalogs?node=12',
            refresh,
        })
        expect(kind().getByRole('tab', {name: 'Скольжения'})).toHaveAttribute(
            'aria-selected',
            'true',
        )
        expect(screen.getByRole('heading', {name: 'А-200'})).toBeVisible()
        expect(tree.queryByRole('button', {name: 'А-200'})).not.toBeInTheDocument()
        fireEvent.change(search, {target: {value: text}})
        await user.click(tree.getByRole('button', {name: 'Добавить в справочник подшипников'}))
        await user.click(screen.getByRole('button', {name: 'Добавить подшипник'}))
        const form = creation()
        expect(form.getByRole('combobox', {name: 'Фирма'})).toHaveTextContent('Фирма А')
        expect(form.getByText('Подшипник скольжения')).toBeVisible()
        expect(form.queryByRole('combobox', {name: 'Вид подшипника'})).not.toBeInTheDocument()
        chooseKind('Качения')
        expect(form.getByText('Подшипник скольжения')).toBeVisible()
        fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {target: {value: name}})
        fireEvent.change(form.getByRole('spinbutton', {name: 'Диаметр вала, мм'}), {
            target: {value: '70'},
        })
        await user.click(form.getByRole('button', {name: 'Создать'}))
        await waitFor(() =>
            expect(request).toHaveBeenCalledWith(
                expect.objectContaining({
                    iface: apiIfaces.catalogItem,
                    method: apiMethods.create,
                    data: expect.objectContaining({
                        parent_id: 10,
                        name,
                        details: expect.objectContaining({kind: 'slide', d_shaft_mm: '70'}),
                    }),
                }),
                expect.any(Function),
            ),
        )
        expect(
            screen.queryByText('Запись недоступна в выбранном справочнике'),
        ).not.toBeInTheDocument()
        fireEvent.change(search, {target: {value: duringRefresh}})
        finishRefresh()
        expect(await screen.findByRole('heading', {name})).toBeVisible()
        expect(screen.getByLabelText('Адрес записи')).toHaveTextContent(/^42$/)
        expect(screen.getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toHaveValue(70)
        expect(search).toHaveValue(expected)
        expect(
            tree
                .getAllByRole('button', {name})
                .filter((button) => button.getAttribute('aria-current') === 'true'),
        ).toHaveLength(1)
        await user.clear(search)
        expect(tree.getAllByRole('button', {name})).toHaveLength(2)
    },
)

test('можно начать первую модель класса у другой фирмы, отказ и отмена сохраняют выбор', async () => {
    const {user, tree, kind, chooseKind, request} = await setup({failure: 'Создание отклонено'})
    await user.click(tree.getByRole('button', {name: 'Фирма А'}))
    chooseKind('Скольжения')
    fireEvent.contextMenu(tree.getByRole('button', {name: 'Фирма В'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить подшипник'}))
    const form = creation()
    expect(form.getByRole('combobox', {name: 'Фирма'})).toHaveTextContent('Фирма В')
    expect(form.getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toBeVisible()
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Первая модель'},
    })
    await user.click(form.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByText('Создание отклонено')).toBeVisible()
    expect(screen.getByText('Не удалось добавить подшипник')).toBeVisible()
    expect(screen.getByLabelText('Адрес записи')).toHaveTextContent(/^bearing-folder:10$/)
    expect(tree.getByRole('button', {name: 'Фирма А'})).toHaveAttribute('aria-current', 'true')
    expect(form.getByRole('textbox', {name: 'Название'})).toHaveValue('Первая модель')
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            method: apiMethods.create,
            data: expect.objectContaining({parent_id: 30}),
        }),
        expect.any(Function),
    )
    await user.click(form.getByRole('button', {name: 'Отмена'}))
    expect(screen.getByRole('heading', {name: 'Фирма А'})).toBeVisible()
    expect(kind().getByRole('tab', {name: 'Скольжения'})).toHaveAttribute('aria-selected', 'true')
})

test('если перечитывание не удалось, открывает модель из подтверждённого ответа создания', async () => {
    let failRefresh: (error: Error) => void = () => {}
    const refresh = new Promise<void>((_, reject) => {
        failRefresh = reject
    })
    const {user, tree, search, request} = await setup({
        initialAddress: '/catalogs?node=12',
        fullCreateResponse: true,
        refresh,
    })
    fireEvent.change(search, {target: {value: 'А-200'}})
    await user.click(tree.getByRole('button', {name: 'Добавить в справочник подшипников'}))
    await user.click(screen.getByRole('button', {name: 'Добавить подшипник'}))
    const form = creation()
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Модель из ответа'},
    })
    fireEvent.change(form.getByRole('spinbutton', {name: 'Диаметр вала, мм'}), {
        target: {value: '67'},
    })
    await user.click(form.getByRole('button', {name: 'Создать'}))
    await waitFor(() =>
        expect(
            request.mock.calls.filter(([command]) => command.iface === apiIfaces.catalogItemBase),
        ).toHaveLength(2),
    )
    expect(screen.getByLabelText('Адрес записи')).toHaveTextContent(/^12$/)
    expect(screen.queryByText('Запись недоступна в выбранном справочнике')).not.toBeInTheDocument()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    failRefresh(new Error('Список временно недоступен'))
    expect(await screen.findByRole('heading', {name: 'Модель из ответа'})).toBeVisible()
    expect(screen.getByLabelText('Адрес записи')).toHaveTextContent(/^42$/)
    expect(screen.getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toHaveValue(67)
    expect(search).toHaveValue('')
    expect(tree.getByRole('button', {name: 'Модель из ответа'})).toHaveAttribute(
        'aria-current',
        'true',
    )
})

test.each([
    {idOnly: false, searchText: 'из ответа', expectedSearch: 'из ответа', name: 'Фирма из ответа'},
    {idOnly: true, searchText: 'Фирма А', expectedSearch: '', name: 'Новая фирма'},
])(
    'открывает фирму «$name» при отказе перечитывания и сохраняет только подходящий поиск',
    async ({idOnly, searchText, expectedSearch, name}) => {
        let failRefresh: (error: Error) => void = () => {}
        const refresh = new Promise<CatalogCategory[]>((_, reject) => {
            failRefresh = reject
        })
        let recovered = false
        const {user, tree, search, request} = await setup({
            initialAddress: '/catalogs?node=bearing-folder:10',
            firmCreateResponse: (created) =>
                idOnly ? {id: String(created.id)} : {...created, name},
            readCreatedFirms: async (created) =>
                recovered ? [...firms, {...created, name: 'Актуальное название'}] : refresh,
        })
        fireEvent.change(search, {target: {value: searchText}})
        await user.click(tree.getByRole('button', {name: 'Добавить в справочник подшипников'}))
        await user.click(screen.getByRole('button', {name: 'Добавить фирму'}))
        const form = creation()
        fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
            target: {value: 'Новая фирма'},
        })
        await user.click(form.getByRole('button', {name: 'Создать'}))
        await waitFor(() =>
            expect(
                request.mock.calls.filter(
                    ([command]) =>
                        command.iface === apiIfaces.catalogCategory &&
                        command.method === apiMethods.getList,
                ),
            ).toHaveLength(2),
        )
        vi.spyOn(console, 'error').mockImplementation(() => {})
        failRefresh(new Error('Категории временно недоступны'))

        expect(await screen.findByRole('heading', {name})).toBeVisible()
        expect(screen.getByLabelText('Адрес записи')).toHaveTextContent(/^bearing-folder:43$/)
        expect(tree.getByRole('button', {name})).toHaveAttribute('aria-current', 'true')
        expect(search).toHaveValue(expectedSearch)
        expect(screen.queryByRole('region', {name: 'Создание записи справочника'})).toBeNull()

        if (expectedSearch) await user.clear(search)
        recovered = true
        await act(() => queryClient.invalidateQueries({queryKey: queryKeys.catalogs.categories()}))
        expect(await screen.findByRole('heading', {name: 'Актуальное название'})).toBeVisible()
        expect(tree.getByRole('button', {name: 'Актуальное название'})).toHaveAttribute(
            'aria-current',
            'true',
        )
        expect(tree.queryByRole('button', {name})).toBeNull()
        expect(tree.getByRole('button', {name: 'Фирма А'})).toBeVisible()
    },
)

test('ответ создания с другой родительской категорией оставляет черновик и текущий выбор', async () => {
    const {user, tree} = await setup({
        initialAddress: '/catalogs?node=bearing-folder:10',
        firmCreateResponse: (created) => ({...created, parent_id: 20}),
    })
    await user.click(tree.getByRole('button', {name: 'Добавить в справочник подшипников'}))
    await user.click(screen.getByRole('button', {name: 'Добавить фирму'}))
    const form = creation()
    const header = form.getByRole('heading', {name: 'Добавить фирму'}).closest('header')
    expect(header).toContainElement(form.getByRole('button', {name: 'Создать'}))
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Новая фирма'},
    })
    await user.click(form.getByRole('button', {name: 'Создать'}))

    expect(
        await screen.findByText('API не подтвердил создание категории подшипников'),
    ).toBeVisible()
    expect(form.getByRole('textbox', {name: 'Название'})).toHaveValue('Новая фирма')
    expect(tree.getByRole('button', {name: 'Фирма А'})).toHaveAttribute('aria-current', 'true')
    expect(tree.queryByRole('button', {name: 'Новая фирма'})).toBeNull()
})

test.each([
    {cachedCategories: false, label: 'без загруженного списка категорий'},
    {cachedCategories: true, label: 'со старым списком категорий'},
])('открывает созданную фирму при ожидании моделей $label', async ({cachedCategories}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let recovering = false
    let finishRecovery: () => void = () => {}
    const recovery = new Promise<void>((resolve) => {
        finishRecovery = resolve
    })
    let finishModelRead: () => void = () => {}
    const initialModelRead = new Promise<void>((resolve) => {
        finishModelRead = resolve
    })
    const {user, tree, search} = await setup({
        initialModelRead,
        firmListFailure: cachedCategories
            ? undefined
            : new Error('Категории недоступны при первом чтении'),
        readCreatedFirms: async (created) => {
            if (!recovering) throw new Error('Категории недоступны при повторном чтении')
            await recovery
            return [...firms, {...created, name: 'Название после загрузки'}]
        },
    })
    const categoriesKey = queryKeys.catalogs.categories()
    await waitFor(() =>
        expect(queryClient.getQueryState(categoriesKey)?.status).toBe(
            cachedCategories ? 'success' : 'error',
        ),
    )
    fireEvent.change(search, {target: {value: 'Фирма А'}})
    await user.click(tree.getByRole('button', {name: 'Добавить в справочник подшипников'}))
    await user.click(screen.getByRole('button', {name: 'Добавить фирму'}))
    const form = creation()
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Новая фирма'},
    })
    await user.click(form.getByRole('button', {name: 'Создать'}))

    expect(await screen.findByRole('heading', {name: 'Новая фирма'})).toBeVisible()
    expect(tree.getByRole('button', {name: 'Новая фирма'})).toHaveAttribute('aria-current', 'true')
    expect(tree.getByText('Список фирм загружен не полностью.')).toBeVisible()
    expect(search).toHaveValue('')
    expect(queryClient.getQueryState(categoriesKey)).toMatchObject({
        data: cachedCategories ? firms : undefined,
        status: 'error',
        error: expect.objectContaining({message: 'Категории недоступны при повторном чтении'}),
    })

    recovering = true
    let pendingRead: Promise<void> | undefined
    await act(async () => {
        pendingRead = queryClient.invalidateQueries({queryKey: categoriesKey})
        await waitFor(() =>
            expect(queryClient.getQueryState(categoriesKey)?.fetchStatus).toBe('fetching'),
        )
    })
    expect(tree.getByRole('button', {name: 'Новая фирма'})).toHaveAttribute('aria-current', 'true')
    await act(async () => {
        finishRecovery()
        await pendingRead
    })
    expect(await screen.findByRole('heading', {name: 'Название после загрузки'})).toBeVisible()
    expect(tree.getByRole('button', {name: 'Название после загрузки'})).toHaveAttribute(
        'aria-current',
        'true',
    )
    expect(tree.getByRole('button', {name: 'Фирма А'})).toBeVisible()
    expect(tree.queryByRole('button', {name: 'Новая фирма'})).toBeNull()
    expect(tree.queryByText('Список фирм загружен не полностью.')).toBeNull()
    expect(tree.queryByText('В этом классе пока нет моделей.')).toBeNull()
    expect(tree.getByRole('button', {name: 'Аналоги'})).toBeDisabled()

    finishModelRead()
    await waitFor(() =>
        expect(queryClient.getQueryState(queryKeys.catalogs.itemBases(1))?.status).toBe('success'),
    )

    recovering = false
    await act(() => queryClient.resetQueries({queryKey: categoriesKey}))
    expect(await tree.findByText('Не удалось загрузить справочник.')).toBeVisible()
    expect(tree.queryByRole('button', {name: 'Новая фирма'})).toBeNull()
})

test('выбор аналога и переходы по истории раскрывают модель в её классе', async () => {
    const {user, tree, kind, chooseKind, search, router} = await setup({
        initialAddress: '/catalogs?node=11',
    })
    expect(screen.getByRole('heading', {name: 'А-100'})).toBeVisible()
    expect(tree.queryByRole('button', {name: 'А-100'})).not.toBeInTheDocument()
    fireEvent.change(search, {target: {value: 'А-100'}})
    await user.click(tree.getByRole('button', {name: 'Аналоги'}))
    const analogs = within(screen.getByRole('dialog', {name: 'Поиск аналогов подшипников'}))
    await user.click(analogs.getByRole('tab', {name: 'Скольжения'}))
    await user.click(analogs.getByRole('button', {name: 'Б-200'}))
    expect(screen.getByLabelText('Адрес записи')).toHaveTextContent(/^11$/)
    await user.click(analogs.getByRole('button', {name: 'Применить'}))
    expect(kind().getByRole('tab', {name: 'Скольжения'})).toHaveAttribute('aria-selected', 'true')
    expect(search).toHaveValue('')
    expect(await screen.findByRole('heading', {name: 'Б-200'})).toBeVisible()
    expect(tree.getByRole('button', {name: 'Б-200'})).toHaveAttribute('aria-current', 'true')
    expect(tree.queryByRole('button', {name: 'Б-100 старый'})).not.toBeInTheDocument()

    fireEvent.change(search, {target: {value: 'Б-200'}})
    await act(() => router.navigate(-1))
    expect(screen.getByRole('heading', {name: 'А-100'})).toBeVisible()
    expect(kind().getByRole('tab', {name: 'Качения'})).toHaveAttribute('aria-selected', 'true')
    expect(search).toHaveValue('')
    expect(tree.getByRole('button', {name: 'А-100'})).toHaveAttribute('aria-current', 'true')

    chooseKind('Скольжения')
    expect(kind().getByRole('tab', {name: 'Скольжения'})).toHaveAttribute('aria-selected', 'true')
    chooseKind('Качения')
    fireEvent.change(search, {target: {value: 'Б-200'}})
    await act(() => router.navigate(1))
    expect(screen.getByRole('heading', {name: 'Б-200'})).toBeVisible()
    expect(kind().getByRole('tab', {name: 'Скольжения'})).toHaveAttribute('aria-selected', 'true')
    expect(search).toHaveValue('Б-200')
    expect(tree.getByRole('button', {name: 'Б-200'})).toHaveAttribute('aria-current', 'true')
})

test('история выбора аналога восстанавливает исходную модель из локального профиля', async () => {
    localStorage.setItem('diez.catalogs.anonymous.bearings.node', '11')
    const {user, tree, kind, search, router} = await setup()
    expect(screen.getByRole('status', {name: 'Адрес записи'})).toBeEmptyDOMElement()
    expect(screen.getByRole('heading', {name: 'А-100'})).toBeVisible()

    await user.click(tree.getByRole('button', {name: 'Аналоги'}))
    const analogs = within(screen.getByRole('dialog', {name: 'Поиск аналогов подшипников'}))
    await user.click(analogs.getByRole('tab', {name: 'Скольжения'}))
    await user.click(analogs.getByRole('button', {name: 'Б-200'}))
    await user.click(analogs.getByRole('button', {name: 'Применить'}))
    expect(await screen.findByRole('heading', {name: 'Б-200'})).toBeVisible()

    fireEvent.change(search, {target: {value: 'А-100'}})
    await act(() => router.navigate(-1))
    expect(screen.getByRole('heading', {name: 'А-100'})).toBeVisible()
    expect(kind().getByRole('tab', {name: 'Качения'})).toHaveAttribute('aria-selected', 'true')
    expect(tree.getByRole('button', {name: 'А-100'})).toHaveAttribute('aria-current', 'true')
    expect(search).toHaveValue('А-100')

    await act(() => router.navigate(1))
    expect(screen.getByRole('heading', {name: 'Б-200'})).toBeVisible()
    expect(kind().getByRole('tab', {name: 'Скольжения'})).toHaveAttribute('aria-selected', 'true')
    expect(tree.getByRole('button', {name: 'Б-200'})).toHaveAttribute('aria-current', 'true')
    expect(search).toHaveValue('')
})

async function refreshAfterBearingConflict(action: string) {
    const original = model(11, 10, 'А-100', {kind: 'rolling', d_in_mm: 30})
    const other = model(12, 10, 'А-200', {kind: 'rolling', d_in_mm: 45})
    const {user, tree, request, search} = await setup({
        initialAddress: '/catalogs?node=11',
        initialModels: [original, other],
    })
    const diameter = () => screen.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})
    const name = () => screen.getByRole('textbox', {name: 'Название'})
    const save = () => screen.getByRole('button', {name: 'Сохранить'})
    expect(diameter()).toHaveValue(30)
    const latest = {...original, details: {kind: 'rolling', d_in_mm: 32}}
    let release!: () => void
    let fail!: (reason: Error) => void
    const refresh = new Promise<void>((resolve, reject) => {
        release = resolve
        fail = reject
    })
    const attempts: unknown[] = []
    request.mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getCapabilities)
            return parse({catalogItemExpectedVersion: true})
        if (command.iface === apiIfaces.catalogItemBase) {
            await refresh
            return parse([latest, other])
        }
        if (command.iface === apiIfaces.catalogItem && command.method === apiMethods.update) {
            attempts.push(command.data)
            if (attempts.length <= 2) throw new ApiResponseError('CATALOG_ITEM_STALE')
            return parse({...latest, name: 'Обновлённое имя'})
        }
        throw new Error(`Неожиданный запрос ${command.iface}.${command.method}`)
    })
    fireEvent.change(name(), {target: {value: 'Черновик'}})
    for (const attempt of [1, 2]) {
        await user.click(save())
        await waitFor(() => expect(attempts).toHaveLength(attempt))
        await waitFor(() => expect(save()).toBeEnabled())
        expect(name()).toHaveValue('Черновик')
        expect(diameter()).toHaveValue(30)
        expect(attempts.at(-1)).toMatchObject({expected: {details: original.details}})
    }

    if (action === 'повторный выбор') {
        fireEvent.change(search, {target: {value: 'А-'}})
        await user.click(tree.getByRole('button', {name: 'А-200'}))
        await screen.findByRole('heading', {name: 'А-200'})
        await user.click(tree.getByRole('button', {name: 'А-100'}))
        await screen.findByRole('heading', {name: 'А-100'})
    } else {
        await user.click(screen.getByRole('button', {name: 'Отмена'}))
    }
    await waitFor(() => expect(name()).toBeDisabled())
    expect(diameter()).toBeDisabled()
    expect(save()).toBeDisabled()
    await user.type(name(), 'Новый черновик')
    expect(name()).toHaveValue('А-100')
    return {release, fail, user, name, diameter, save, attempts, latest}
}

test('после конфликта правок подшипника показывает ошибку обновления списка', async () => {
    const {fail, diameter, attempts} = await refreshAfterBearingConflict('отмена')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = vi.spyOn(toast, 'error')
    fail(new Error('Список временно недоступен'))
    await waitFor(() =>
        expect(error).toHaveBeenCalledWith(
            'Не удалось обновить справочник подшипников',
            expect.objectContaining({description: 'Список временно недоступен'}),
        ),
    )
    expect(diameter()).toHaveValue(30)
    expect(attempts).toHaveLength(2)
})

test.each(['отмена', 'повторный выбор'])(
    'после конфликта правок подшипника ввод заблокирован до ответа справочника (%s)',
    async (action) => {
        const {release, user, name, diameter, save, attempts, latest} =
            await refreshAfterBearingConflict(action)
        release()
        await waitFor(() => expect(diameter()).toHaveValue(32))
        expect(name()).toBeEnabled()
        expect(name()).toHaveValue('А-100')
        fireEvent.change(name(), {target: {value: 'Обновлённое имя'}})
        await user.click(save())
        await waitFor(() => expect(attempts).toHaveLength(3))
        expect(attempts.at(-1)).toMatchObject({
            expected: {details: latest.details},
            details: {d_in_mm: 32},
        })
    },
)
