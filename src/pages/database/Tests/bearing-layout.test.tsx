import {render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import type {CatalogItem} from '@/entities/catalog'
import {catalogsRepository} from '@/features/catalog-tree'
import {queryClient, queryKeys} from '@/shared/api'

import {BearingFields} from '../ui/common/BearingFields'

beforeEach(() => {
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([])
})

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

test('параметры скольжения разделены на части, ноль сбрасывает критерий аналогов', async () => {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'bearing',
            name: 'Подшипники',
            cid: null,
            description: null,
            is_editable_by_user: false,
        },
    ])
    const common: CatalogItem = {
        id: 1,
        catalog_id: 1,
        catalog_category_id: null,
        parent_id: null,
        name: 'Исходный',
        path: 'Фирма/Исходный',
        ciid: null,
        details: {kind: 'slide'},
        order_index: 0,
        deleted_at: null,
    }
    const loadItems = vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
        common,
        {
            ...common,
            id: 2,
            parent_id: 10,
            name: 'С вкладышем',
            details: {kind: 'slide', journal_pad_cnt: 1},
        },
    ])
    render(
        <AppProviders>
            <BearingFields item={{id: 'b', kind: 'slide'}} change={() => {}} />
        </AppProviders>,
    )
    expect(screen.getByRole('heading', {name: 'Опорная часть'})).toBeInTheDocument()
    expect(screen.getByRole('heading', {name: 'Упорная часть'})).toBeInTheDocument()
    expect(screen.queryByLabelText('Класс подшипников для поиска')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', {name: 'Аналоги'}))
    const analogs = within(screen.getByRole('tabpanel', {name: 'Аналоги'}))
    await userEvent.click(analogs.getByRole('tab', {name: 'Скольжения'}))
    const result = await screen.findByRole('button', {name: /^Исходный/})
    expect(result).toHaveTextContent(/^Исходный$/)
    expect(result).toHaveAttribute('data-variant', 'ghost')
    expect(loadItems).toHaveBeenCalledWith([1])
    const journal = within(analogs.getByRole('region', {name: 'Опорная часть'}))
    const thrust = within(analogs.getByRole('region', {name: 'Упорная часть'}))
    const input = journal.getByLabelText('Число вкладышей, шт')
    const thrustCount = thrust.getByLabelText('Число вкладышей, шт')
    const radial = analogs.getByLabelText('Радиальный зазор, мкм')
    const axial = analogs.getByLabelText('Осевой зазор, мкм')
    const shaft = analogs.getByLabelText('Диаметр вала, мм')
    expect(input).toAppearBefore(radial)
    expect(radial).toAppearBefore(thrustCount)
    expect(thrustCount).toAppearBefore(axial)
    expect(axial).toAppearBefore(shaft)
    await userEvent.type(input, '1eabc')
    expect(input).toHaveValue(1)
    await userEvent.click(input)
    await userEvent.paste('xyz')
    expect(input).toHaveValue(1)
    expect(screen.queryByRole('button', {name: 'Исходный'})).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', {name: 'Выбрать подшипник'}))
    expect(
        screen.queryByRole('spinbutton', {name: 'Радиальный зазор, мкм'}),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', {name: 'Аналоги'}))
    expect(input).toHaveValue(1)
    expect(screen.queryByRole('button', {name: 'Исходный'})).not.toBeInTheDocument()
    await userEvent.clear(input)
    await userEvent.type(input, '0')
    expect(screen.getByRole('button', {name: 'Исходный'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'С вкладышем'})).toBeInTheDocument()
    queryClient.setQueryData(queryKeys.catalogs.categories(), [
        {
            id: 10,
            catalog_id: 1,
            parent_id: null,
            name: 'Фирма',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: '2026-11-12T00:00:00.000Z',
        },
    ])
    await waitFor(() =>
        expect(screen.queryByRole('button', {name: 'С вкладышем'})).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('button', {name: 'Исходный'})).toBeInTheDocument()
})

test.each(['rolling', 'slide'] as const)(
    'фирма отображается после параметров, а вид скрыт: %s',
    async (kind) => {
        vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
            {
                id: 1,
                type: 'bearing',
                name: 'Подшипники',
                cid: null,
                description: null,
                is_editable_by_user: false,
            },
        ])
        vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
            {
                id: 1,
                catalog_id: 1,
                catalog_category_id: null,
                parent_id: null,
                name: '315933',
                path: 'SKF/315933',
                ciid: null,
                details: {kind},
                order_index: 0,
                deleted_at: null,
            },
        ])
        render(
            <AppProviders>
                <BearingFields item={{id: 'b', kind, catalogItemId: 1}} change={() => {}} />
            </AppProviders>,
        )
        const section = screen.getByRole('region', {name: 'Параметры подшипника'})
        const firm = within(section).getByText('Фирма')
        expect(await within(section).findByText('SKF')).toBeInTheDocument()
        expect(within(section).queryByText('Вид')).not.toBeInTheDocument()
        expect(within(section).getAllByRole('term').at(-1)).toBe(firm)
        await userEvent.click(screen.getByRole('tab', {name: 'Аналоги'}))
        expect(within(section).getAllByRole('term').at(-1)).toBe(firm)
        expect(within(section).queryByText('Вид')).not.toBeInTheDocument()
    },
)

test('при перечитывании справочника сохраняет ввод и не заменяет изменённую или удалённую карточку одноимённой', async () => {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 2,
            type: 'bearing',
            name: 'Подшипники',
            cid: 'BR',
            description: null,
            is_editable_by_user: false,
        },
    ])
    const selected: CatalogItem = {
        id: 14986,
        catalog_id: 2,
        catalog_category_id: null,
        parent_id: null,
        name: 'ОП2',
        path: 'Россия/ОП2',
        ciid: 'M',
        details: {kind: 'slide', radial_clearance_mm: '0'},
        order_index: 0,
        deleted_at: null,
    }
    const other = {...selected, id: 38435, details: {kind: 'slide', radial_clearance_mm: '200'}}
    const load = vi
        .spyOn(catalogsRepository, 'getItemsByCatalogs')
        .mockResolvedValue([selected, other])
    const item = {
        id: 'b',
        fulcrum: 'f1',
        name: 'ОП2',
        catalogItemId: 14986,
        kind: 'slide',
        radial_clearance_mm: 0,
    }
    const change = vi.fn<(key: string, value: unknown) => void>()
    const user = userEvent.setup()
    render(
        <AppProviders>
            <BearingFields item={item} change={change} />
        </AppProviders>,
    )
    const input = screen.getByRole('combobox', {name: 'Название подшипника'})
    await user.click(input)
    await user.type(input, 'ОП')
    expect(await screen.findByRole('option', {name: /ОП2.*неизвестен.*14986/})).toBeVisible()
    expect(screen.getByRole('option', {name: /ОП2.*200 мкм.*38435/})).toBeVisible()
    const key = queryKeys.catalogs.itemsByCatalogs([2])
    load.mockResolvedValue([
        other,
        {...selected, details: {kind: 'slide', radial_clearance_mm: '100'}},
    ])
    await queryClient.invalidateQueries({queryKey: key})
    expect(await screen.findByRole('alert')).toHaveTextContent('Карточка подшипника изменилась')
    expect(input).toHaveValue('ОП')
    expect(screen.getByRole('option', {name: /100 мкм.*14986/})).toBeVisible()
    load.mockResolvedValue([other, {...selected, deleted_at: '2026-12-22'}])
    await queryClient.invalidateQueries({queryKey: key})
    await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent('Карточка подшипника недоступна'),
    )
    expect(input).toHaveValue('ОП')
    expect(screen.queryByRole('option', {name: /14986/})).toBeNull()
    expect(screen.getByRole('heading', {name: /ОП2.*неизвестен.*14986/})).toBeVisible()
    expect(change).not.toHaveBeenCalled()
    await user.click(screen.getByRole('option', {name: /ОП2.*200 мкм.*38435/}))
    expect(change).toHaveBeenCalledWith(
        '__catalog__',
        expect.objectContaining({
            id: 'b',
            fulcrum: 'f1',
            catalogItemId: 38435,
            radial_clearance_mm: 200,
        }),
    )
})

test('SKF_coef показывает коэффициенты без единиц измерения и не меняет точность записи', async () => {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 2,
            type: 'bearing',
            name: 'Подшипники',
            cid: null,
            description: null,
            is_editable_by_user: false,
        },
    ])
    const details = {
        kind: 'rolling',
        d_in_mm: 5.427000045776367,
        d_out_mm: '3.572999954223633',
        d_roller_mm: 4.650000095367432,
        contact_angle_deg: 0.3970000147819519,
        rollers_cnt: 9,
    }
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
        {
            id: 26023,
            catalog_id: 2,
            catalog_category_id: null,
            parent_id: 14694,
            name: '6205',
            path: 'SKF_coef/6205',
            ciid: null,
            details,
            order_index: 0,
            deleted_at: null,
        },
    ])
    const change = vi.fn<(key: string, value: unknown) => void>()
    render(
        <AppProviders>
            <BearingFields
                item={{id: 'b', ...details, name: 'Старое название', catalogItemId: 26023}}
                change={change}
            />
        </AppProviders>,
    )
    const section = screen.getByRole('region', {name: 'Параметры подшипника'})
    expect(section).not.toHaveTextContent(/мм|град|шт/)
    expect(await within(section).findByText('SKF_coef')).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('Карточка подшипника изменилась')
    expect(section).toHaveTextContent('Коэффициент внутреннего кольца5,427')
    expect(section).toHaveTextContent('Коэффициент наружного кольца3,573')
    expect(section).toHaveTextContent('Коэффициент сепаратора0,397')
    expect(section).not.toHaveTextContent(/мм|град|шт|5.4270000/)
    expect(change).not.toHaveBeenCalled()
})
