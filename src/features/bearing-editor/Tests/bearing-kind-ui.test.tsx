import {render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import type {CatalogItemBase} from '@/entities/catalog'
import {parseLoginResponse, useSessionStore} from '@/entities/session'
import type {JsonObject} from '@/shared/api'

import type {BearingDto} from '../model/types'
import {BearingForm} from '../ui/BearingForm'

const {updateBearing, createBearing} = vi.hoisted(() => ({
    createBearing: vi.fn<(dto: BearingDto) => Promise<{id: number}>>(),
    updateBearing:
        vi.fn<(params: {original: CatalogItemBase; dto: BearingDto}) => Promise<CatalogItemBase>>(),
}))

vi.mock('../hooks/useBearingForm', () => ({
    useBearingForm: () => ({
        create: {isPending: false, mutateAsync: createBearing},
        createType: {isPending: false},
        update: {isPending: false, mutateAsync: updateBearing},
        remove: {isPending: false},
    }),
}))

afterEach(() => vi.restoreAllMocks())

const firm = {
    id: '2',
    name: 'SKF_coef',
    kind: 'folder' as const,
    children: [],
    item: null,
    itemCount: 0,
    bearingCategoryId: 2,
}

test('класс качения показан над названием, а вид фирмы остаётся полем формы', () => {
    render(<BearingForm catalogId={1} selected={null} firms={[]} items={[]} />)

    const kind = screen.getByText('Подшипник качения')
    const name = screen.getByRole('textbox', {name: 'Название'})
    const angle = screen.getByRole('spinbutton', {name: 'Угол с опорой, град'})
    const count = screen.getByRole('spinbutton', {name: 'Число тел качения, шт'})
    const firmField = screen.getByRole('combobox', {name: 'Фирма'})

    expect(kind).toAppearBefore(screen.getByRole('heading', {name: 'Новый подшипник'}))
    expect(kind).toAppearBefore(name)
    expect(screen.queryByRole('combobox', {name: 'Вид подшипника'})).not.toBeInTheDocument()
    expect(name).toAppearBefore(screen.getByRole('spinbutton', {name: 'Внутренний диаметр, мм'}))
    expect(angle).toAppearBefore(count)
    expect(count).toAppearBefore(firmField)
    expect(firmField).toAppearBefore(screen.getByRole('combobox', {name: 'Вид'}))
})

test('диаметр тел качения подписан во множественном числе с единицами', () => {
    render(<BearingForm catalogId={1} selected={null} firms={[]} items={[]} />)

    expect(screen.getByRole('spinbutton', {name: /^Диаметр тел/})).toHaveAccessibleName(
        'Диаметр тел качения, мм',
    )
})

test('для заданного класса скольжения показывает соответствующие части и общий диаметр вала', () => {
    render(<BearingForm catalogId={1} selected={null} firms={[]} items={[]} fixedKind="slide" />)

    const journal = screen.getByRole('group', {name: 'Опорная часть'})
    const thrust = screen.getByRole('group', {name: 'Упорная часть'})
    const shaft = screen.getByRole('spinbutton', {name: 'Диаметр вала, мм'})

    expect(screen.getByText('Подшипник скольжения')).toAppearBefore(
        screen.getByRole('textbox', {name: 'Название'}),
    )
    expect(screen.queryByRole('combobox', {name: 'Вид подшипника'})).not.toBeInTheDocument()
    expect(
        screen.queryByRole('spinbutton', {name: 'Внутренний диаметр, мм'}),
    ).not.toBeInTheDocument()
    expect(journal).toAppearBefore(thrust)
    expect(thrust).toAppearBefore(shaft)
    expect(within(journal).queryByRole('spinbutton', {name: 'Диаметр вала, мм'})).toBeNull()
    expect(within(thrust).queryByRole('spinbutton', {name: 'Диаметр вала, мм'})).toBeNull()
    expect(shaft).toAppearBefore(screen.getByRole('combobox', {name: 'Фирма'}))
})

test('сохраняет один диаметр вала и читает его из ответа без пересчёта зазоров', async () => {
    const savedNotice = vi.spyOn(toast, 'success').mockReturnValue('сохранение')
    const details = {
        kind: 'slide',
        d_shaft_mm: 50,
        journal_pad_cnt: 5,
        radial_clearance_mm: 0.2,
        thrust_pad_cnt: 4,
        axial_clearance_mm: 0.15,
    }
    const selected: CatalogItemBase = {
        id: 20,
        catalog_id: 1,
        parent_id: 2,
        name: 'Вкладыш',
        path: 'SKF_coef/Вкладыш',
        details,
        order_index: 0,
        deleted_at: null,
    }
    updateBearing.mockResolvedValueOnce({
        ...selected,
        details: {...details, d_shaft_mm: 55.5},
    })
    const user = userEvent.setup()
    render(
        <BearingForm
            catalogId={1}
            selected={selected}
            firms={[firm]}
            items={[]}
            initialFirmId={2}
        />,
    )

    expect(screen.getByText('Подшипник скольжения')).toAppearBefore(
        screen.getByRole('heading', {name: 'Вкладыш'}),
    )
    expect(screen.queryByRole('combobox', {name: 'Вид подшипника'})).not.toBeInTheDocument()
    const shaft = screen.getByRole('spinbutton', {name: 'Диаметр вала, мм'})
    expect(shaft).toHaveValue(50)
    await user.clear(shaft)
    await user.type(shaft, '55.52')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))

    await waitFor(() => expect(shaft).toHaveValue(55.5))
    expect(savedNotice).toHaveBeenCalledExactlyOnceWith('Изменения подшипника сохранены')
    expect(updateBearing).toHaveBeenCalledWith({
        original: selected,
        dto: {
            name: 'Вкладыш',
            catalog_id: 1,
            parent_id: 2,
            details: {
                kind: 'slide',
                d_shaft_mm: '55.52',
                journal_pad_cnt: 5,
                radial_clearance_mm: 0.2,
                thrust_pad_cnt: 4,
                axial_clearance_mm: 0.15,
            },
        },
    })
    expect(screen.getByRole('spinbutton', {name: 'Радиальный зазор, мкм'})).toHaveValue(0.2)
    expect(screen.getByRole('spinbutton', {name: 'Осевой зазор, мкм'})).toHaveValue(0.15)
})

test('показывает причину ошибки редактирования и сохраняет ввод формы', async () => {
    const errorNotice = vi.spyOn(toast, 'error').mockReturnValue('ошибка')
    const savedNotice = vi.spyOn(toast, 'success').mockReturnValue('сохранение')
    updateBearing.mockRejectedValueOnce(new Error('Сервер отклонил запись'))
    const selected: CatalogItemBase = {
        id: 21,
        catalog_id: 1,
        parent_id: 2,
        name: '6205',
        path: null,
        details: {d_in_mm: 25},
        order_index: 0,
        deleted_at: null,
    }
    const user = userEvent.setup()
    render(
        <BearingForm
            catalogId={1}
            selected={selected}
            firms={[firm]}
            items={[]}
            initialFirmId={2}
        />,
    )

    const name = screen.getByRole('textbox', {name: 'Название'})
    expect(screen.getByText('Подшипник качения')).toAppearBefore(name)
    await user.type(name, '-2RS')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))

    await waitFor(() =>
        expect(errorNotice).toHaveBeenCalledExactlyOnceWith(
            'Не удалось сохранить изменения подшипника',
            {
                description: 'Сервер отклонил запись',
            },
        ),
    )
    expect(name).toHaveValue('6205-2RS')
    expect(savedNotice).not.toHaveBeenCalled()
})

test.each([
    {userDefined: true, label: 'Записан пользователем'},
    {userDefined: false, label: 'Штатный подшипник'},
    {userDefined: undefined, label: 'Происхождение неизвестно'},
])(
    'при правке коэффициентов сохраняет скрытое число тел и происхождение «$label»',
    async ({userDefined, label}) => {
        const user = userEvent.setup()
        const origin: JsonObject = userDefined === undefined ? {} : {userDefined}
        const selected = {
            id: 20,
            catalog_id: 1,
            parent_id: 2,
            name: '6205',
            path: null,
            details: {kind: 'rolling', ...origin, rollers_cnt: 9, d_in_mm: 2},
            order_index: 0,
            deleted_at: null,
        }
        const details = {...selected.details, d_in_mm: '3'}
        updateBearing.mockResolvedValueOnce({...selected, details})
        render(
            <BearingForm
                catalogId={1}
                selected={selected}
                firms={[firm]}
                items={[]}
                initialFirmId={2}
            />,
        )
        expect(screen.getByText(label)).toBeVisible()
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
        expect(
            screen.queryByRole('spinbutton', {name: /Число тел качения/}),
        ).not.toBeInTheDocument()
        const input = screen.getByRole('spinbutton', {name: 'Коэффициент внутреннего кольца'})
        await user.clear(input)
        await user.type(input, '3')
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() =>
            expect(updateBearing).toHaveBeenLastCalledWith({
                original: selected,
                dto: {name: '6205', catalog_id: 1, parent_id: 2, details},
            }),
        )
    },
)

test('для производителя _coef поясняет назначение коэффициентов и зазоров', async () => {
    const user = userEvent.setup()
    const {unmount} = render(
        <BearingForm catalogId={1} selected={null} firms={[firm]} items={[]} initialFirmId={2} />,
    )
    const inner = screen.getByRole('spinbutton', {name: 'Коэффициент внутреннего кольца'})
    expect(screen.getByRole('spinbutton', {name: 'Коэффициент наружного кольца'})).toBeVisible()
    expect(screen.getByRole('spinbutton', {name: 'Коэффициент тел качения'})).toBeVisible()
    expect(screen.queryByRole('spinbutton', {name: /Число тел качения/})).not.toBeInTheDocument()
    expect(screen.getByRole('spinbutton', {name: 'Коэффициент сепаратора'})).toBeVisible()
    await user.type(inner, '-1.5')
    expect(inner).toHaveValue(-1.5)

    unmount()
    render(
        <BearingForm
            catalogId={1}
            selected={null}
            firms={[firm]}
            items={[]}
            initialFirmId={2}
            fixedKind="slide"
        />,
    )
    expect(screen.getByRole('spinbutton', {name: 'Диаметр вала, мм'})).toBeVisible()
    expect(
        within(screen.getByRole('group', {name: 'Опорная часть'})).getByRole('spinbutton', {
            name: 'Радиальный зазор, мкм',
        }),
    ).toBeVisible()
    const thrust = within(screen.getByRole('group', {name: 'Упорная часть'}))
    expect(thrust.getByRole('spinbutton', {name: 'Число вкладышей, шт'})).toBeVisible()
    expect(thrust.getByRole('spinbutton', {name: 'Осевой зазор, мкм'})).toBeVisible()
})

const slide: CatalogItemBase = {
    id: 20,
    catalog_id: 1,
    parent_id: 2,
    name: 'ОП2',
    path: null,
    details: {kind: 'slide', radial_clearance_mm: '200', axial_clearance_mm: 0},
    order_index: 0,
    deleted_at: null,
}
const duplicate = {
    ...slide,
    id: 21,
    parent_id: 7,
    name: 'оп2 ',
    details: {kind: 'slide', radial_clearance_mm: '130'},
}
const nestedFirm = {
    ...firm,
    children: [
        {
            ...firm,
            id: '7',
            bearingCategoryId: 7,
            children: [
                {
                    id: '21',
                    item: duplicate,
                    name: duplicate.name,
                    kind: 'item' as const,
                    children: [],
                    itemCount: 1,
                },
            ],
        },
    ],
}

test('повторно предупреждает о дубликате при открытии и позволяет изменить имя без потери зазора', async () => {
    const notice = vi.spyOn(toast, 'warning').mockReturnValue('дубль')
    const user = userEvent.setup()
    const props = {catalogId: 1, initialFirmId: 2, firms: [nestedFirm], items: [slide, duplicate]}
    const {rerender} = render(<BearingForm {...props} selected={slide} />)
    expect(notice).toHaveBeenCalledOnce()
    expect(screen.getByText(/0 означает, что зазор неизвестен/)).toBeVisible()
    expect(screen.getByRole('spinbutton', {name: 'Радиальный зазор, мкм'})).toHaveValue(200)
    rerender(<BearingForm {...props} selected={null} />)
    rerender(<BearingForm {...props} selected={slide} />)
    expect(notice).toHaveBeenCalledTimes(2)
    updateBearing.mockResolvedValueOnce({...slide, name: 'ОП2-200'})
    await user.type(screen.getByRole('textbox', {name: 'Название'}), '-200')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(notice).toHaveBeenCalledTimes(2)
    expect(updateBearing).toHaveBeenCalledWith({
        original: slide,
        dto: expect.objectContaining({name: 'ОП2-200', details: slide.details}),
    })
})

test('одноимённые модели другой фирмы и текущая карточка не дают предупреждение', () => {
    const notice = vi.spyOn(toast, 'warning').mockReturnValue('дубль')
    render(
        <BearingForm
            catalogId={1}
            initialFirmId={2}
            firms={[
                {
                    ...firm,
                    children: [
                        {
                            id: '20',
                            item: slide,
                            name: slide.name,
                            kind: 'item',
                            children: [],
                            itemCount: 1,
                        },
                    ],
                },
                {...nestedFirm, id: '3', bearingCategoryId: 3},
            ]}
            items={[slide, duplicate]}
            selected={slide}
        />,
    )
    expect(notice).not.toHaveBeenCalled()
})

test.each([
    [0, false],
    [9, true],
] as const)(
    'при создании дубликата сообщает о нём без запрета записи, роль %i',
    async (role, flag) => {
        const notice = vi.spyOn(toast, 'warning').mockReturnValue('дубль')
        const previous = useSessionStore.getState().user
        const {user} = parseLoginResponse({id: 4, login: 'name', token: 'test', roles: [role]})
        useSessionStore.setState({user})
        try {
            const operator = userEvent.setup()
            createBearing.mockResolvedValueOnce({id: 99})
            render(
                <BearingForm
                    catalogId={1}
                    initialFirmId={2}
                    firms={[nestedFirm]}
                    items={[duplicate]}
                    fixedKind="slide"
                    selected={null}
                />,
            )
            await operator.type(screen.getByRole('textbox', {name: 'Название'}), 'ОП2')
            await operator.click(screen.getByRole('button', {name: 'Создать'}))
            expect(notice).toHaveBeenCalledOnce()
            expect(createBearing).toHaveBeenLastCalledWith(
                expect.objectContaining({details: expect.objectContaining({userDefined: flag})}),
            )
        } finally {
            useSessionStore.setState({user: previous})
        }
    },
)
