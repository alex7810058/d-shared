import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import type {CatalogItemBase} from '@/entities/catalog'
import {catalogsRepository} from '@/features/catalog-tree'
import {queryClient} from '@/shared/api'

import {CatalogsPage} from './CatalogsPage'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    localStorage.clear()
})

const base = {catalog_id: 1, path: null, order_index: 0, deleted_at: null}

function model(id: number, name: string, details: CatalogItemBase['details'], parent_id = 10) {
    return {...base, id, parent_id, name, details}
}

async function setup(items: CatalogItemBase[]) {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'bearing',
            name: null,
            cid: null,
            description: null,
            is_editable_by_user: false,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {...base, id: 10, parent_id: null, name: 'Фирма А', ciid: null},
        {...base, id: 11, parent_id: null, name: 'Фирма Б', ciid: null},
        {...base, id: 20, parent_id: null, name: 'Фирма_coef', ciid: null},
    ])
    vi.spyOn(catalogsRepository, 'getItemBases').mockResolvedValue(items)
    const user = userEvent.setup()
    render(
        <MemoryRouter initialEntries={['/catalogs']}>
            <CatalogsPage />
        </MemoryRouter>,
        {wrapper: AppProviders},
    )
    const tree = within(await screen.findByRole('complementary', {name: 'Дерево справочника'}))
    const trigger = await tree.findByRole('button', {name: 'Аналоги'})
    await waitFor(() => expect(trigger).toBeEnabled())

    return {
        tree,
        trigger,
        user,
        open: async () => {
            await user.click(trigger)
            return within(screen.getByRole('dialog', {name: 'Поиск аналогов подшипников'}))
        },
    }
}

function resultNames(panel: ReturnType<typeof within>) {
    const results = within(panel.getByRole('region', {name: 'Результаты поиска аналогов'}))
    return results.queryAllByRole('button').map((button) => button.textContent)
}

test('справочник сразу показывает аналоги и фильтрует их числовым полем', async () => {
    const {open, user} = await setup([
        model(1, 'Модель 25', {kind: 'rolling', d_in_mm: 25}),
        model(2, 'Модель 30', {kind: 'rolling', d_in_mm: 30}),
    ])
    const panel = await open()
    expect(panel.queryByRole('button', {name: 'Найти'})).not.toBeInTheDocument()
    expect(panel.queryByRole('tab', {name: 'Выбрать подшипник'})).not.toBeInTheDocument()
    expect(resultNames(panel)).toEqual(['Модель 25', 'Модель 30'])
    const diameter = panel.getByRole('spinbutton', {
        name: 'Внутренний диаметр, мм',
    }) as HTMLInputElement
    expect(diameter).toBeEnabled()
    expect(diameter).toHaveAttribute('step', '1')
    await user.type(diameter, '29')
    expect(resultNames(panel)).toEqual([])
    diameter.stepUp()
    fireEvent.input(diameter)
    expect(resultNames(panel)).toEqual(['Модель 30'])
    await user.clear(diameter)
    expect(resultNames(panel)).toEqual(['Модель 25', 'Модель 30'])
})

test('в качении отмеченный нулевой угол учитывается, а нулевые диаметры и число тел пропускаются', async () => {
    const {open, user} = await setup([
        model(1, 'Нулевой угол А', {kind: 'rolling', d_in_mm: '25.0', contact_angle_deg: 0}),
        model(2, 'Нулевой угол Б', {kind: 'rolling', d_in_mm: 30, contact_angle_deg: '0,0'}),
        model(3, 'Без угла', {kind: 'rolling', d_in_mm: 25}),
        model(4, 'Другой угол', {kind: 'rolling', d_in_mm: 25, contact_angle_deg: 50}),
        model(5, 'Коэффициенты', {kind: 'rolling', d_in_mm: 25, contact_angle_deg: 0}, 20),
        model(6, 'Скольжение', {kind: 'slide', contact_angle_deg: 0}),
        model(7, 'Служебная запись', {}),
    ])
    const panel = await open()
    const diameter = panel.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})
    expect(diameter).toBeEnabled()
    expect(panel.getAllByRole('spinbutton').map((input) => input.getAttribute('name'))).toEqual([
        'values.d_in_mm',
        'values.d_out_mm',
        'values.d_roller_mm',
        'values.contact_angle_deg',
        'values.rollers_cnt',
    ])
    await user.click(panel.getByRole('checkbox', {name: 'Учитывать Диаметр тел качения, мм'}))
    await user.click(panel.getByRole('checkbox', {name: 'Учитывать Число тел качения, шт'}))
    for (const name of [
        'Внутренний диаметр, мм',
        'Внешний диаметр, мм',
        'Диаметр тел качения, мм',
        'Число тел качения, шт',
    ]) {
        await user.type(panel.getByRole('spinbutton', {name}), '0')
    }
    expect(resultNames(panel).sort()).toEqual([
        'Без угла',
        'Другой угол',
        'Нулевой угол А',
        'Нулевой угол Б',
    ])

    const angle = 'Угол с опорой, град'
    await user.click(panel.getByRole('checkbox', {name: `Учитывать ${angle}`}))
    await user.type(panel.getByRole('spinbutton', {name: angle}), '0')
    expect(resultNames(panel)).toEqual(['Нулевой угол А', 'Нулевой угол Б'])
    const preview = within(panel.getByRole('region', {name: 'Параметры найденной модели'}))
    expect(preview.getByText(angle).nextElementSibling).toHaveTextContent(/^0$/)

    await user.clear(diameter)
    await user.type(diameter, '25')
    expect(resultNames(panel)).toEqual(['Нулевой угол А'])

    await user.click(panel.getByRole('checkbox', {name: 'Учитывать Внутренний диаметр, мм'}))
    await user.clear(panel.getByRole('spinbutton', {name: angle}))
    expect(resultNames(panel)).toHaveLength(4)
})

test('модели с пустым или отсутствующим классом находятся среди аналогов качения', async () => {
    const geometry = {d_in_mm: 25, d_shaft_mm: 70}
    const {open, user} = await setup([
        model(1, 'Старая модель А', {...geometry, kind: ''}),
        model(2, 'Старая модель Б', geometry),
        model(3, 'Модель скольжения', {...geometry, kind: 'slide'}),
    ])
    const panel = await open()
    const diameter = 'Внутренний диаметр, мм'
    await user.type(panel.getByRole('spinbutton', {name: diameter}), '25')
    expect(resultNames(panel)).toEqual(['Старая модель А', 'Старая модель Б'])

    await user.click(panel.getByRole('tab', {name: 'Скольжения'}))
    const shaft = 'Диаметр вала, мм'
    await user.click(panel.getByRole('checkbox', {name: `Учитывать ${shaft}`}))
    await user.type(panel.getByRole('spinbutton', {name: shaft}), '70')
    expect(resultNames(panel)).toEqual(['Модель скольжения'])
})

test('скольжение ищется по общему валу и числу вкладышей и зазорам обеих частей', async () => {
    const slide = {
        kind: 'slide',
        d_shaft_mm: 70,
        journal_pad_cnt: 0,
        radial_clearance_mm: 0,
        thrust_pad_cnt: 0,
        axial_clearance_mm: 0,
    }
    const {open, user} = await setup([
        model(1, 'Совпадение', slide),
        model(2, 'Другой вал', {...slide, d_shaft_mm: 80}),
        model(3, 'Другое число опорных вкладышей', {...slide, journal_pad_cnt: 1}),
        model(4, 'Другой радиальный зазор', {...slide, radial_clearance_mm: 0.2}),
        model(5, 'Другое число упорных вкладышей', {...slide, thrust_pad_cnt: 1}),
        model(6, 'Другой осевой зазор', {...slide, axial_clearance_mm: 0.2}),
        model(7, 'Пустой зазор', {...slide, radial_clearance_mm: ''}),
        model(8, 'Отсутствуют параметры', {kind: 'slide', d_shaft_mm: 70}),
    ])
    const panel = await open()
    await user.click(panel.getByRole('tab', {name: 'Скольжения'}))
    expect(panel.getAllByRole('checkbox')).toHaveLength(5)
    await user.click(panel.getByRole('button', {name: 'Совпадение'}))
    expect(panel.getAllByText('Неизвестен')).toHaveLength(2)
    const journal = within(panel.getByRole('region', {name: 'Опорная часть'}))
    const thrust = within(panel.getByRole('region', {name: 'Упорная часть'}))
    const shaft = panel.getByRole('spinbutton', {name: 'Диаметр вала, мм'})
    expect(thrust.getByRole('spinbutton', {name: 'Осевой зазор, мкм'})).toAppearBefore(shaft)
    await user.click(panel.getByRole('checkbox', {name: 'Учитывать Диаметр вала, мм'}))
    await user.click(shaft)
    await user.paste('70,0')
    expect(shaft).toHaveValue(70)
    for (const [group, name] of [
        [journal, 'Число вкладышей, шт'],
        [journal, 'Радиальный зазор, мкм'],
        [thrust, 'Число вкладышей, шт'],
        [thrust, 'Осевой зазор, мкм'],
    ] as const) {
        await user.type(group.getByRole('spinbutton', {name}), '0')
    }
    // Ноль означает неизвестный зазор. Число вкладышей по-прежнему учитывается.
    expect(resultNames(panel)).toEqual(
        expect.arrayContaining([
            'Совпадение',
            'Другой радиальный зазор',
            'Другой осевой зазор',
            'Пустой зазор',
        ]),
    )
    expect(resultNames(panel)).toHaveLength(4)
    const radial = journal.getByRole('spinbutton', {name: 'Радиальный зазор, мкм'})
    await user.clear(radial)
    await user.type(radial, '0.2')
    expect(resultNames(panel)).toEqual(['Другой радиальный зазор'])
    await user.clear(radial)
    await user.clear(shaft)
    await user.type(shaft, '0')
    expect(resultNames(panel)).toContain('Другой вал')
})

test('результаты аналогов можно закрыть без выбора или открыть карточку из свёрнутой фирмы', async () => {
    const {open, tree, trigger, user} = await setup([
        model(1, 'Исходная модель', {kind: 'rolling', d_in_mm: 25}),
        model(2, 'Модель из другой фирмы', {kind: 'rolling', d_in_mm: 30}, 11),
        model(3, 'Соседняя модель', {kind: 'rolling', d_in_mm: 35}, 11),
    ])
    const search = tree.getByRole('textbox', {name: 'Поиск по справочнику'})
    fireEvent.change(search, {target: {value: 'Исходная модель'}})
    await user.click(tree.getByRole('button', {name: 'Исходная модель'}))
    expect(screen.getByRole('heading', {name: 'Исходная модель'})).toBeVisible()
    expect(tree.queryByRole('button', {name: 'Фирма Б'})).not.toBeInTheDocument()

    let panel = await open()
    await user.type(panel.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'}), '123')
    expect(panel.getByText('Нет результатов')).toBeVisible()
    expect(panel.getByRole('button', {name: 'Применить'})).toBeDisabled()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(search).toHaveValue('Исходная модель')
    expect(tree.getByRole('button', {name: 'Исходная модель'})).toHaveAttribute(
        'aria-current',
        'true',
    )
    expect(tree.queryByRole('button', {name: 'Фирма Б'})).not.toBeInTheDocument()

    panel = await open()
    expect(panel.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})).toHaveValue(null)
    expect(resultNames(panel)).toContain('Модель из другой фирмы')
    await user.click(panel.getByRole('button', {name: 'Модель из другой фирмы'}))
    await user.click(panel.getByText('Закрыть', {selector: 'button'}))
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(search).toHaveValue('Исходная модель')
    expect(tree.getByRole('button', {name: 'Исходная модель'})).toHaveAttribute(
        'aria-current',
        'true',
    )

    panel = await open()
    const result = panel.getByRole('button', {name: 'Модель из другой фирмы'})
    result.focus()
    await user.keyboard('{Enter}')
    expect(result).toHaveAttribute('aria-pressed', 'true')
    await user.click(panel.getByRole('button', {name: 'Применить'}))
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', {name: 'Модель из другой фирмы'})).toBeVisible()
    expect(tree.getByRole('button', {name: 'Модель из другой фирмы'})).toHaveAttribute(
        'aria-current',
        'true',
    )
    expect(tree.getByRole('button', {name: 'Соседняя модель'})).toBeVisible()
    expect(tree.getByRole('button', {name: 'Фирма А'})).toBeVisible()
})

test('одинаковые маркировки различаются по фирме и открывают выбранную карточку', async () => {
    const {open, user} = await setup([
        model(1, '6205', {kind: 'rolling', d_in_mm: 25}),
        model(2, '6205', {kind: 'rolling', d_in_mm: '30,5'}, 11),
    ])
    const panel = await open()
    expect(resultNames(panel)).toEqual(['6205', '6205'])
    const first = panel.getByRole('button', {name: '6205, Фирма А'})
    expect(first).toHaveAttribute('aria-pressed', 'true')
    const result = panel.getByRole('button', {name: '6205, Фирма Б'})
    const preview = () => within(panel.getByRole('region', {name: 'Параметры найденной модели'}))
    expect(preview().getByText('Внутренний диаметр, мм').nextElementSibling).toHaveTextContent('25')
    expect(panel.queryByText(/Параметры ·/)).not.toBeInTheDocument()
    await user.click(result)
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(result).toHaveAttribute('aria-pressed', 'true')
    await user.hover(first)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Фирма А')
    expect(result).toHaveAttribute('aria-pressed', 'true')
    expect(preview().getByText('Внутренний диаметр, мм').nextElementSibling).toHaveTextContent(
        '30,5',
    )
    await user.click(panel.getByRole('button', {name: 'Применить'}))
    const details = within(screen.getByRole('region', {name: 'Свойства записи справочника'}))
    expect(details.getByRole('heading', {name: '6205'})).toBeVisible()
    expect(details.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})).toHaveValue(30.5)
})

test('большая выдача раскрывается порциями и изменение условий возвращает начало списка', async () => {
    const rows = Array.from({length: 90}, (_, index) =>
        model(index + 1, `Модель ${String(index + 1).padStart(3, '0')}`, {
            kind: 'rolling',
            d_in_mm: index + 1,
        }),
    )
    const {open, user} = await setup(rows)
    const panel = await open()
    expect(panel.queryByRole('button', {name: 'Модель 090'})).not.toBeInTheDocument()

    const more = panel.getByRole('button', {name: 'Показать ещё'})
    act(() => more.focus())
    await user.keyboard('{Enter}')
    expect(panel.getByRole('button', {name: 'Модель 081'})).toHaveFocus()
    expect(panel.getByRole('button', {name: 'Модель 090'})).toBeVisible()
    await user.click(panel.getByRole('button', {name: 'Модель 090'}))

    const diameter = panel.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'})
    await user.type(diameter, '90')
    expect(resultNames(panel)).toEqual(['Модель 090'])
    await user.clear(diameter)
    expect(panel.queryByRole('button', {name: 'Модель 090'})).not.toBeInTheDocument()
    expect(panel.getByRole('button', {name: 'Модель 001'})).toHaveAttribute('aria-pressed', 'true')
    await user.click(panel.getByRole('button', {name: 'Показать ещё'}))
    await user.click(panel.getByRole('button', {name: 'Модель 090'}))
    await user.click(panel.getByRole('button', {name: 'Применить'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', {name: 'Модель 090'})).toBeVisible()
})
