import {act, fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useEffect, useState} from 'react'
import {MemoryRouter, useLocation} from 'react-router'
import {toast} from 'sonner'
import {expect, test, vi} from 'vitest'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {AggregateSchemes} from '../ui/schemes/AggregateSchemes'
const unit: AggregateDraft = {
    id: 1,
    name: 'Насос',
    deleted_at: null,
    blocks: [{id: 'a'}, {id: 'b'}],
    shafts: [
        {id: 'sh1', block: 'a', number: '1', name: 'Вал 1'},
        {id: 'sh2', block: 'b', number: '2', name: 'Вал 2'},
    ],
    fulcrums: [{id: 'f', block: 'b', number: '1', name: 'Опора 1'}],
    transmissions: [],
    supplements: [],
}
test('схемы переключаются, а выбор типа показывает элементы всех блоков', async () => {
    const user = userEvent.setup()
    render(
        <MemoryRouter>
            <AggregateSchemes unit={unit} />
        </MemoryRouter>,
    )
    const panel = screen.getByRole('region', {name: 'Схемы агрегата'})
    expect(within(panel).getByRole('button', {name: /Вал 1/})).toBeInTheDocument()
    expect(within(panel).getByRole('button', {name: /Вал 2/})).toBeInTheDocument()
    await user.click(within(panel).getByRole('tab', {name: 'Кинематическая'}))
    expect(within(panel).getByRole('tab', {name: 'Кинематическая'})).toHaveAttribute(
        'aria-selected',
        'true',
    )
    await user.click(within(panel).getByRole('button', {name: 'Опора'}))
    expect(within(panel).getByRole('button', {name: /Опора 1/})).toBeInTheDocument()
    expect(within(panel).queryByRole('button', {name: /Вал 2/})).not.toBeInTheDocument()
})

test('лоадер остаётся до загрузки изображения браузером и скрывается после неё', () => {
    render(
        <MemoryRouter>
            <AggregateSchemes
                unit={unit}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        </MemoryRouter>,
    )
    expect(screen.getByRole('status', {name: 'Загрузка изображения схемы'})).toBeVisible()
    fireEvent.load(screen.getByAltText('Функциональная схема'))
    expect(
        screen.queryByRole('status', {name: 'Загрузка изображения схемы'}),
    ).not.toBeInTheDocument()
})

test('размер схемы ограничен и восстанавливается отдельно для агрегата и вкладки', async () => {
    const user = userEvent.setup()
    const images = {
        functional: 'data:image/png;base64,YQ==',
        cinematic: 'data:image/png;base64,Yg==',
    }
    const layout = (id: number) => (
        <MemoryRouter>
            <AggregateSchemes
                unit={{
                    ...unit,
                    id,
                    shafts: [{...unit.shafts[0]!, placement: {functional: '(100,50)(200,100)'}}],
                }}
                images={images}
            />
        </MemoryRouter>
    )
    const {rerender, unmount} = render(layout(991))
    const functional = screen.getByAltText('Функциональная схема')
    Object.defineProperties(functional, {
        naturalWidth: {value: 500},
        naturalHeight: {value: 250},
    })
    fireEvent.load(functional)
    const handle = screen.getByRole('button', {name: 'Изменить размер схемы'})
    vi.spyOn(functional.parentElement!, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 500, 250),
    )
    await user.pointer([
        {target: handle, keys: '[MouseLeft>]', coords: {clientX: 500}},
        {target: handle, coords: {clientX: 0}},
        {target: handle, keys: '[/MouseLeft]', coords: {clientX: 0}},
    ])
    expect(functional).toHaveStyle({width: '400px'})
    await user.pointer([
        {target: handle, keys: '[MouseLeft>]', coords: {clientX: 400}},
        {target: handle, coords: {clientX: 4000}},
        {target: handle, keys: '[/MouseLeft]', coords: {clientX: 4000}},
    ])
    const maximum = `${Math.floor((window.innerWidth * 2) / 3)}px`
    expect(functional).toHaveStyle({width: maximum})
    expect(screen.getByLabelText('Область вала 1. Вал 1')).toHaveStyle({
        left: '20%',
        top: '20%',
        width: '20%',
        height: '20%',
    })
    await user.click(screen.getByRole('tab', {name: 'Кинематическая'}))
    const cinematic = screen.getByAltText('Кинематическая схема')
    fireEvent.load(cinematic)
    expect(cinematic).not.toHaveStyle({width: maximum})
    await user.click(screen.getByRole('tab', {name: 'Функциональная'}))
    fireEvent.load(screen.getByAltText('Функциональная схема'))
    expect(screen.getByAltText('Функциональная схема')).toHaveStyle({width: maximum})
    rerender(layout(992))
    fireEvent.load(screen.getByAltText('Функциональная схема'))
    expect(screen.getByAltText('Функциональная схема')).not.toHaveStyle({width: maximum})
    unmount()
    render(layout(991))
    fireEvent.load(screen.getByAltText('Функциональная схема'))
    expect(screen.getByAltText('Функциональная схема')).toHaveStyle({width: maximum})
})

test('без изображения сброс области не отображается даже при выбранном элементе', async () => {
    const user = userEvent.setup()
    render(
        <MemoryRouter>
            <AggregateSchemes unit={unit} onChange={() => {}} onImageChange={() => {}} />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', {name: '1. Вал 1'}))
    expect(screen.queryByRole('button', {name: 'Сбросить область'})).not.toBeInTheDocument()
})

test('текстовые метки читаются из служебной записи, состояние восстанавливается из ссылки', async () => {
    const withText = {
        ...unit,
        shafts: [...unit.shafts, {id: '__fp__', _texts: [{id: 'note1', text: 'Метка'}]}],
    }
    render(
        <MemoryRouter
            initialEntries={['/?dbScheme=cinematic&dbSchemeType=text&dbSchemeElement=note1']}
        >
            <AggregateSchemes unit={withText} />
        </MemoryRouter>,
    )
    expect(screen.getByRole('tab', {name: 'Кинематическая'})).toHaveAttribute(
        'aria-selected',
        'true',
    )
    expect(screen.getByRole('button', {name: 'Метка'})).toHaveAttribute('aria-pressed', 'true')
})

test('выбор вала другого блока переключает блок и вкладку редактора', async () => {
    const user = userEvent.setup()
    render(
        <MemoryRouter initialEntries={['/?dbBlock=a&dbTab=general']}>
            <AggregateSchemes unit={unit} />
            <LocationProbe />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', {name: '2. Вал 2'}))
    expect(screen.getByTestId('location')).toHaveTextContent('dbBlock=b')
    expect(screen.getByTestId('location')).toHaveTextContent('dbTab=shafts')
    await user.click(screen.getByRole('button', {name: 'Опора'}))
    await user.click(screen.getByRole('button', {name: '1. Опора 1'}))
    expect(screen.getByTestId('location')).toHaveTextContent('dbTab=fulcrums')
    await user.click(screen.getByRole('button', {name: 'Вал'}))
    expect(screen.getByRole('button', {name: '1. Вал 1'})).toHaveAttribute('aria-pressed', 'true')
})

function LocationProbe() {
    return <output data-testid="location">{useLocation().search}</output>
}

test('независимую подпись можно создать, изменить и удалить', async () => {
    const user = userEvent.setup()
    function Harness() {
        const [draft, setDraft] = useState(unit)
        return (
            <AggregateSchemes
                unit={draft}
                onChange={setDraft}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text']}>
            <Harness />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', {name: 'Добавить текст'}))
    expect(screen.queryByLabelText('Текст пометки')).not.toBeInTheDocument()
    const input = screen.getByLabelText('Текст на схеме')
    await user.type(input, 'Фундамент')
    expect(screen.getByRole('button', {name: 'Фундамент'})).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Размер текста'))
    await user.type(screen.getByLabelText('Размер текста'), '20')
    expect(screen.getByLabelText('Размер текста')).toHaveValue(20)
    await user.click(screen.getByRole('button', {name: 'Удалить текст Фундамент'}))
    expect(screen.queryByRole('button', {name: 'Фундамент'})).not.toBeInTheDocument()
})

test('новую надпись можно создать рамкой на схеме', () => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    })
    function Harness() {
        const [draft, setDraft] = useState(unit)
        return (
            <AggregateSchemes
                unit={draft}
                onChange={setDraft}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text']}>
            <Harness />
        </MemoryRouter>,
    )
    fireEvent.mouseDown(screen.getByAltText('Функциональная схема'), {clientX: 20, clientY: 20})
    fireEvent.mouseMove(window, {clientX: 100, clientY: 60})
    fireEvent.mouseUp(window, {clientX: 100, clientY: 60})
    expect(screen.getByLabelText('Область текста Текст')).toHaveStyle({
        left: '10%',
        top: '20%',
        width: '40%',
        height: '40%',
    })
    expect(screen.getByRole('textbox', {name: 'Текст на схеме'})).toBeInTheDocument()
    rect.mockRestore()
})

test('каждую длинную пометку можно удалить из списка независимо от выбора', async () => {
    const user = userEvent.setup()
    const longName =
        'Очень длинное название пометки, которое должно обрезаться и не сдвигать крестик'
    const initial = {
        ...unit,
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _texts: [
                    {id: 'one', text: longName},
                    {id: 'two', text: 'Вторая'},
                ],
            },
        ],
    }
    function Harness() {
        const [draft, setDraft] = useState<AggregateDraft>(initial)
        return <AggregateSchemes unit={draft} onChange={setDraft} />
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text&dbSchemeElement_text=two']}>
            <Harness />
        </MemoryRouter>,
    )
    const label = screen.getByRole('button', {name: longName})
    expect(label).toHaveAttribute('title', longName)
    expect(within(label).getByText(longName)).toHaveClass('truncate')
    expect(screen.getByRole('button', {name: 'Вторая'})).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', {name: `Удалить текст ${longName}`}))
    expect(screen.queryByRole('button', {name: longName})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Вторая'})).toHaveAttribute('aria-pressed', 'true')
})

test('загрузка и удаление изображения меняют только выбранную схему', async () => {
    const user = userEvent.setup()
    function Harness() {
        const [images, setImages] = useState({
            functional: '',
            cinematic: 'data:image/png;base64,YQ==',
        })
        return (
            <AggregateSchemes
                unit={unit}
                images={images}
                onImageChange={(kind, value) =>
                    setImages((current) => ({...current, [kind]: value}))
                }
            />
        )
    }
    render(
        <MemoryRouter>
            <Harness />
        </MemoryRouter>,
    )
    await user.upload(
        screen.getByLabelText('Загрузить изображение'),
        new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'a.svg', {type: 'image/svg+xml'}),
    )
    expect(await screen.findByAltText('Функциональная схема')).toHaveAttribute(
        'src',
        expect.stringMatching(/^data:image\/svg\+xml/),
    )
    await user.click(screen.getByRole('button', {name: 'Удалить изображение'}))
    expect(screen.queryByAltText('Функциональная схема')).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Кинематическая'}))
    expect(screen.getByAltText('Кинематическая схема')).toBeInTheDocument()
})

test('перемещение сохраняет координаты отдельно для двух схем', async () => {
    const user = userEvent.setup()
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    })
    const start = {
        ...unit,
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _texts: [
                    {
                        id: 't',
                        text: 'Метка',
                        placement: {
                            functional: '(10%, 10%)(30%, 30%)',
                            cinematic: '(40%, 40%)(60%, 60%)',
                        },
                    },
                ],
            },
        ],
    }
    function Harness() {
        const [draft, setDraft] = useState(start)
        return (
            <AggregateSchemes
                unit={draft}
                onChange={setDraft}
                images={{
                    functional: 'data:image/png;base64,YQ==',
                    cinematic: 'data:image/png;base64,YQ==',
                }}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text&dbSchemeElement_text=t']}>
            <Harness />
        </MemoryRouter>,
    )
    const marker = screen.getByLabelText('Область текста Метка')
    expect(marker).toHaveStyle({left: '10%', top: '10%'})
    fireEvent.mouseDown(screen.getByRole('button', {name: 'Переместить текст Метка'}), {
        clientX: 20,
        clientY: 10,
    })
    fireEvent.mouseMove(window, {clientX: 40, clientY: 20})
    fireEvent.mouseUp(window)
    expect(marker).toHaveStyle({left: '20%', top: '20%'})
    fireEvent.mouseDown(screen.getByRole('button', {name: 'Изменить размер области Метка'}), {
        clientX: 80,
        clientY: 40,
    })
    fireEvent.mouseMove(window, {clientX: 100, clientY: 50})
    fireEvent.mouseUp(window)
    expect(marker).toHaveStyle({width: '30%', height: '30%'})
    fireEvent.mouseDown(
        screen.getByRole('button', {name: 'Изменить верхний левый угол текста Метка'}),
        {
            clientX: 40,
            clientY: 20,
        },
    )
    fireEvent.mouseMove(window, {clientX: 50, clientY: 25})
    fireEvent.mouseUp(window)
    expect(marker).toHaveStyle({left: '25%', top: '25%', width: '25%', height: '25%'})
    fireEvent.mouseDown(screen.getByAltText('Функциональная схема'), {clientX: 20, clientY: 20})
    fireEvent.mouseMove(window, {clientX: 100, clientY: 60})
    fireEvent.mouseUp(window, {clientX: 100, clientY: 60})
    expect(marker).toHaveStyle({left: '10%', top: '20%', width: '40%', height: '40%'})
    await user.click(screen.getByRole('button', {name: 'Сбросить область'}))
    expect(screen.queryByLabelText('Область текста Метка')).not.toBeInTheDocument()
    fireEvent.mouseDown(screen.getByAltText('Функциональная схема'), {clientX: 20, clientY: 20})
    fireEvent.mouseUp(window, {clientX: 100, clientY: 60})
    expect(screen.getByLabelText('Область текста Метка')).toHaveStyle({left: '10%', top: '20%'})
    await user.click(screen.getByRole('tab', {name: 'Кинематическая'}))
    expect(screen.getByLabelText('Область текста Метка')).toHaveStyle({left: '40%', top: '40%'})
    rect.mockRestore()
})

test('схема отображает существующие координаты в пикселях из Vue', () => {
    const draft = {
        ...unit,
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _texts: [{id: 't', text: 'Старая', placement: {functional: '(10, 20)(90, 60)'}}],
            },
        ],
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text&dbSchemeElement_text=t']}>
            <AggregateSchemes
                unit={draft}
                onChange={() => {}}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        </MemoryRouter>,
    )
    expect(screen.getByLabelText('Область текста Старая')).toHaveStyle({
        left: '10px',
        top: '20px',
        width: '80px',
        height: '40px',
    })
})

test('текст можно редактировать на схеме с переносами строк и без потери управления рамкой', async () => {
    const user = userEvent.setup()
    const initial = {
        ...unit,
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _texts: [
                    {id: 't', text: 'Первая', placement: {functional: '(10%, 10%)(60%, 60%)'}},
                ],
            },
        ],
    }
    function Harness() {
        const [draft, setDraft] = useState(initial)
        return (
            <AggregateSchemes
                unit={draft}
                onChange={setDraft}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text&dbSchemeElement_text=t']}>
            <Harness />
        </MemoryRouter>,
    )
    const field = screen.getByRole('textbox', {name: 'Текст на схеме'})
    await user.click(field)
    await user.keyboard('{End}{Enter}Вторая')
    expect(field).toHaveValue('Первая\nВторая')
    expect(screen.getByRole('button', {name: /^Первая\s+Вторая$/})).toBeInTheDocument()
    expect(field).toHaveAttribute('wrap', 'soft')
    expect(screen.getByRole('button', {name: /Переместить текст/})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: /Изменить размер области/})).toBeInTheDocument()
})

test('щелчок по другой пометке позволяет сразу редактировать её на изображении', async () => {
    const user = userEvent.setup()
    const initial = {
        ...unit,
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _texts: [
                    {id: 'a', text: 'Первая', placement: {functional: '(5%, 5%)(40%, 40%)'}},
                    {id: 'b', text: 'Другая', placement: {functional: '(50%, 50%)(90%, 90%)'}},
                ],
            },
        ],
    }
    function Harness() {
        const [draft, setDraft] = useState(initial)
        return (
            <AggregateSchemes
                unit={draft}
                onChange={setDraft}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text&dbSchemeElement_text=a']}>
            <Harness />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('textbox', {name: 'Текст на схеме Другая'}))
    await user.keyboard('{End}{Enter}Новая строка')
    expect(screen.getByLabelText('Текст на схеме')).toHaveValue('Другая\nНовая строка')
})

test('размечает выбранный вал, выбирает его область и сбрасывает её', async () => {
    const user = userEvent.setup()
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    })
    function Harness() {
        const [draft, setDraft] = useState(unit)
        return (
            <AggregateSchemes
                unit={draft}
                onChange={setDraft}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        )
    }
    render(
        <MemoryRouter>
            <Harness />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', {name: '1. Вал 1'}))
    fireEvent.mouseDown(screen.getByAltText('Функциональная схема'), {clientX: 20, clientY: 20})
    fireEvent.mouseUp(window, {clientX: 100, clientY: 60})
    expect(screen.getByLabelText('Область вала 1. Вал 1')).toHaveStyle({
        left: '10%',
        top: '20%',
        width: '40%',
        height: '40%',
    })
    await user.click(screen.getByRole('button', {name: 'Сбросить область'}))
    expect(screen.queryByLabelText('Область вала 1. Вал 1')).not.toBeInTheDocument()
    rect.mockRestore()
})

test.each([
    {mode: 'shaft', id: 's', label: '1. Вал', role: 'вала'},
    {mode: 'fulcrum', id: 'f', label: '1. Опора 1', role: 'опоры'},
    {mode: 'transmission', id: 't', label: 'Передача', role: 'передачи'},
    {mode: 'supplement', id: 'x', label: 'Колесо 8', role: 'довеска'},
])('рисует, перемещает и сбрасывает область: $mode', async ({mode, id, label, role}) => {
    const user = userEvent.setup()
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    })
    const initial = {
        ...unit,
        shafts: [{id: 's', block: 'b', number: '1', name: 'Вал'}],
        fulcrums: [{id: 'f', block: 'b', number: '1', name: 'Опора'}],
        transmissions: [{id: 't', block: 'b', name: 'Передача'}],
        supplements: [{id: 'x', shaft: 's', type: 'wheel', nblades: '8'}],
    }
    function Harness() {
        const [draft, setDraft] = useState<AggregateDraft>(initial)
        return (
            <AggregateSchemes
                unit={draft}
                onChange={setDraft}
                images={{
                    functional: 'data:image/png;base64,YQ==',
                    cinematic: 'data:image/png;base64,YQ==',
                }}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={[`/?dbSchemeType=${mode}&dbSchemeElement_${mode}=${id}`]}>
            <Harness />
            <LocationProbe />
        </MemoryRouter>,
    )
    const img = screen.getByAltText('Функциональная схема')
    fireEvent.mouseDown(img, {clientX: 20, clientY: 20})
    fireEvent.mouseUp(window, {clientX: 100, clientY: 60})
    const area = screen.getByLabelText(`Область ${role} ${label}`)
    expect(area).toHaveStyle({left: '10%', top: '20%', width: '40%', height: '40%'})
    fireEvent.mouseDown(screen.getByRole('button', {name: `Выбрать область ${role} ${label}`}), {
        clientX: 30,
        clientY: 30,
    })
    fireEvent.mouseMove(window, {clientX: 50, clientY: 40})
    fireEvent.mouseUp(window)
    expect(area).toHaveStyle({left: '20%', top: '30%'})
    fireEvent.mouseDown(
        screen.getByRole('button', {name: `Изменить нижний правый угол ${role} ${label}`}),
        {clientX: 100, clientY: 60},
    )
    fireEvent.mouseMove(window, {clientX: 120, clientY: 70})
    fireEvent.mouseUp(window)
    expect(area).toHaveStyle({width: '50%', height: '50%'})
    await user.click(screen.getByRole('tab', {name: 'Кинематическая'}))
    expect(screen.queryByLabelText(`Область ${role} ${label}`)).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Функциональная'}))
    expect(screen.getByLabelText(`Область ${role} ${label}`)).toHaveStyle({
        left: '20%',
        width: '50%',
    })
    const warning = vi.spyOn(toast, 'warning').mockReturnValue('test')
    const error = vi.spyOn(toast, 'error').mockReturnValue('test')
    await user.click(screen.getByRole('button', {name: 'Сбросить область'}))
    expect(screen.queryByLabelText(`Область ${role} ${label}`)).not.toBeInTheDocument()
    expect(warning).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    warning.mockRestore()
    error.mockRestore()
    rect.mockRestore()
})

test('восстанавливает область опоры из маркера и сохраняет другую схему при изменении', async () => {
    const user = userEvent.setup()
    const initial = {
        ...unit,
        fulcrums: [
            {
                id: 'f',
                block: 'b',
                number: '1',
                name: 'Опора 1',
                placement: {functional: '', cinematic: ''},
            },
        ],
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _fulcrum_placements: {
                    f: {
                        number: 1,
                        placement: {
                            functional: '(10%, 10%)(30%, 30%)',
                            cinematic: '(40%, 40%)(60%, 60%)',
                        },
                    },
                },
                _texts: [{id: 'note', text: 'текст'}],
            },
        ],
    }
    let latest = initial
    function Harness() {
        const [draft, setDraft] = useState(initial)
        return (
            <AggregateSchemes
                unit={draft}
                onChange={(value) => {
                    latest = value as typeof initial
                    setDraft(value as typeof initial)
                }}
                images={{
                    functional: 'data:image/png;base64,YQ==',
                    cinematic: 'data:image/png;base64,YQ==',
                }}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=fulcrum&dbSchemeElement_fulcrum=f']}>
            <Harness />
        </MemoryRouter>,
    )
    expect(screen.getByLabelText('Область опоры 1. Опора 1')).toHaveStyle({left: '10%', top: '10%'})
    await user.click(screen.getByRole('button', {name: 'Сбросить область'}))
    const marker = latest.shafts.find((item) => item.id === '__fp__')
    expect(marker?._fulcrum_placements).toEqual({
        f: {number: 1, placement: {functional: '', cinematic: '(40%, 40%)(60%, 60%)'}},
    })
    expect(marker?._texts).toEqual([{id: 'note', text: 'текст'}])
    await user.click(screen.getByRole('tab', {name: 'Кинематическая'}))
    expect(screen.getByLabelText('Область опоры 1. Опора 1')).toHaveStyle({left: '40%', top: '40%'})
})

test.each(['functional', 'cinematic'] as const)(
    'при выборе типа выбирается первая неразмеченная опора на схеме %s',
    async (scheme) => {
        const user = userEvent.setup()
        const initial: AggregateDraft = {
            ...unit,
            fulcrums: [
                {
                    id: 'f1',
                    block: 'b',
                    number: '1',
                    name: 'Опора 1',
                    placement: {[scheme]: '(10%, 10%)(30%, 30%)'},
                },
                {id: 'f2', block: 'b', number: '2', name: 'Опора 2'},
            ],
        }
        render(
            <MemoryRouter initialEntries={[`/?dbScheme=${scheme}`]}>
                <AggregateSchemes
                    unit={initial}
                    onChange={() => {}}
                    images={{functional: '', cinematic: ''}}
                />
            </MemoryRouter>,
        )
        await user.click(screen.getByRole('button', {name: 'Опора'}))
        expect(screen.getByRole('button', {name: '2. Опора 2'})).toHaveAttribute(
            'aria-pressed',
            'true',
        )
    },
)

test('если все опоры размечены, выбирается первая', async () => {
    const user = userEvent.setup()
    const placement = {functional: '(10%, 10%)(30%, 30%)'}
    const initial: AggregateDraft = {
        ...unit,
        fulcrums: [
            {id: 'f1', block: 'b', number: '1', name: 'Опора 1', placement},
            {id: 'f2', block: 'b', number: '2', name: 'Опора 2', placement},
        ],
    }
    render(
        <MemoryRouter initialEntries={['/?dbScheme=functional']}>
            <AggregateSchemes
                unit={initial}
                onChange={() => {}}
                images={{functional: '', cinematic: ''}}
            />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', {name: 'Опора'}))
    expect(screen.getByRole('button', {name: '1. Опора 1'})).toHaveAttribute('aria-pressed', 'true')
})

test('при выборе типа выделяется первая опора по номеру', async () => {
    const user = userEvent.setup()
    const initial: AggregateDraft = {
        ...unit,
        fulcrums: [
            {id: 'f2', block: 'b', number: '2', name: 'Опора 2'},
            {id: 'f1', block: 'b', number: '1', name: 'Опора 1'},
        ],
    }
    render(
        <MemoryRouter>
            <AggregateSchemes
                unit={initial}
                onChange={() => {}}
                images={{functional: '', cinematic: ''}}
            />
            <LocationProbe />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', {name: 'Опора'}))
    expect(screen.getByRole('button', {name: '1. Опора 1'})).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('location')).toHaveTextContent('dbTab=fulcrums')
})

test('выбор цветной области переключает тип, элемент и вкладку блока', async () => {
    const user = userEvent.setup()
    const initial: AggregateDraft = {
        ...unit,
        fulcrums: [
            {
                id: 'f',
                block: 'b',
                number: '1',
                name: 'Опора 1',
                placement: {functional: '(10%, 10%)(30%, 30%)'},
            },
        ],
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=shaft&dbTab=general']}>
            <AggregateSchemes
                unit={initial}
                onChange={() => {}}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
            <LocationProbe />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', {name: 'Выбрать область опоры 1. Опора 1'}))
    expect(screen.getByRole('button', {name: 'Опора'})).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', {name: '1. Опора 1'})).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('location')).toHaveTextContent('dbBlock=b')
    expect(screen.getByTestId('location')).toHaveTextContent('dbTab=fulcrums')
})

test('показывает выноску опоры и сохраняет её перемещение для текущей схемы', async () => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    })
    const initial: AggregateDraft = {
        ...unit,
        fulcrums: [
            {
                id: 'f',
                block: 'b',
                number: '1',
                name: 'Опора 1',
                placement: {functional: '(10%, 10%)(30%, 30%)', notes: {cinematic: {dx: 7, dy: 8}}},
            },
        ],
        bearings: [{id: 'bearing', fulcrum: 'f', kind: 'rolling'}],
    }
    let latest = initial
    function Harness() {
        const [draft, setDraft] = useState(initial)
        return (
            <AggregateSchemes
                unit={draft}
                vibrations={[
                    {fulcrumNumber: 1, direction: 'В', value: 0},
                    {fulcrumNumber: 1, direction: 'Г', value: null},
                    {fulcrumNumber: 2, direction: 'О', value: 9},
                ]}
                onChange={(value) => {
                    latest = value
                    setDraft(value)
                }}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=fulcrum&dbSchemeElement_fulcrum=f']}>
            <Harness />
        </MemoryRouter>,
    )
    const note = screen.getByRole('button', {name: 'Выноска опоры 1'})
    const line = note.parentElement?.querySelector('line')
    expect(line).toHaveAttribute('x1', '100')
    expect(line).toHaveAttribute('y1', '50')
    expect(note).toHaveTextContent(/^Опора 1$/)
    expect(note).not.toHaveTextContent('В 0,00')
    fireEvent.mouseDown(note, {button: 0, clientX: 10, clientY: 10})
    fireEvent.mouseMove(window, {clientX: 30, clientY: 40})
    fireEvent.mouseUp(window)
    expect(latest.shafts.find((row) => row.id === '__fp__')?._fulcrum_placements).toMatchObject({
        f: {placement: {notes: {functional: {dx: 20, dy: 30}, cinematic: {dx: 7, dy: 8}}}},
    })
    rect.mockRestore()
})

test.each([
    {bearings: [], expected: '2'},
    {bearings: [{id: 'one', fulcrum: 'f', kind: 'slide'}], expected: '2 С'},
    {bearings: [{id: 'one', fulcrumId: 'f', kind: 'rolling'}], expected: '2 К'},
    {
        bearings: [
            {id: 'one', fulcrum: 'f', kind: 'rolling'},
            {id: 'two', fulcrumId: 'f', kind: 'rolling'},
        ],
        expected: '2 К',
    },
    {
        bearings: [
            {id: 'one', fulcrum: 'f', kind: 'slide'},
            {id: 'two', fulcrum: 'f', kind: 'slide'},
        ],
        expected: '2 С',
    },
    {bearings: [{id: 'one', fulcrum: 'f', fulcrumId: 'other', kind: 'slide'}], expected: '2'},
    {
        bearings: [
            {id: 'one', fulcrum: 'f', kind: 'slide'},
            {id: 'two', fulcrum: 'f', kind: 'rolling'},
        ],
        expected: '2 С',
    },
])('тип подшипника в выноске: $expected', ({bearings, expected}) => {
    const draft: AggregateDraft = {
        ...unit,
        fulcrums: [
            {id: 'f', number: '2', block: 'b', placement: {functional: '(10%, 10%)(30%, 30%)'}},
        ],
        bearings,
    }
    render(
        <MemoryRouter>
            <AggregateSchemes
                unit={draft}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        </MemoryRouter>,
    )
    const note = screen.getByRole('button', {name: 'Выноска опоры 2'})
    expect(note.firstElementChild?.textContent).toBe(expected)
})

test('выноска использует номер опоры из служебного маркера после открытия', () => {
    const draft: AggregateDraft = {
        ...unit,
        fulcrums: [{id: 'f', block: 'b'}],
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _fulcrum_placements: {
                    f: {number: 15, placement: {functional: '(10%, 10%)(30%, 30%)'}},
                },
            },
        ],
    }
    render(
        <MemoryRouter>
            <AggregateSchemes
                unit={draft}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        </MemoryRouter>,
    )
    expect(screen.getByRole('button', {name: 'Выноска опоры 15'})).toBeInTheDocument()
})

test('движение области отображается сразу, а общий черновик обновляется один раз при отпускании', () => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    })
    const initial: AggregateDraft = {
        ...unit,
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _texts: [{id: 't', text: 'Метка', placement: {functional: '(10%, 10%)(30%, 30%)'}}],
            },
        ],
    }
    const changed = vi.fn<(value: AggregateDraft) => void>()
    function Harness() {
        const [draft, setDraft] = useState(initial)
        return (
            <AggregateSchemes
                unit={draft}
                onChange={(value) => {
                    changed(value)
                    setDraft(value)
                }}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text&dbSchemeElement_text=t']}>
            <Harness />
        </MemoryRouter>,
    )
    const area = screen.getByLabelText('Область текста Метка')
    fireEvent.mouseDown(screen.getByRole('button', {name: 'Переместить текст Метка'}), {
        clientX: 20,
        clientY: 10,
    })
    fireEvent.mouseMove(window, {clientX: 30, clientY: 15})
    fireEvent.mouseMove(window, {clientX: 40, clientY: 20})
    expect(area).toHaveStyle({left: '20%', top: '20%'})
    expect(changed).not.toHaveBeenCalled()
    fireEvent.mouseUp(window)
    expect(changed).toHaveBeenCalledTimes(1)
    expect(area).toHaveStyle({left: '20%', top: '20%'})
    rect.mockRestore()
})

test('область не возвращается назад, пока обновление черновика ещё не отображено', () => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
    })
    const initial: AggregateDraft = {
        ...unit,
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _texts: [{id: 't', text: 'Метка', placement: {functional: '(10%, 10%)(30%, 30%)'}}],
            },
        ],
    }
    let pending: AggregateDraft | undefined
    let apply!: (draft: AggregateDraft) => void
    function Harness() {
        const [draft, setDraft] = useState(initial)
        useEffect(() => {
            apply = setDraft
        }, [])
        return (
            <AggregateSchemes
                unit={draft}
                onChange={(value) => {
                    pending = value
                }}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text&dbSchemeElement_text=t']}>
            <Harness />
        </MemoryRouter>,
    )
    const area = screen.getByLabelText('Область текста Метка')
    fireEvent.mouseDown(screen.getByRole('button', {name: 'Переместить текст Метка'}), {
        clientX: 20,
        clientY: 10,
    })
    fireEvent.mouseMove(window, {clientX: 40, clientY: 20})
    fireEvent.mouseUp(window)
    expect(area).toHaveStyle({left: '20%', top: '20%'})
    expect(pending).toBeDefined()
    act(() => apply(pending!))
    expect(area).toHaveStyle({left: '20%', top: '20%'})
    rect.mockRestore()
})

test('выноска не возвращается назад до отображения сохранённого смещения', () => {
    const initial: AggregateDraft = {
        ...unit,
        fulcrums: [
            {id: 'f', number: '1', block: 'b', placement: {functional: '(10%, 10%)(30%, 30%)'}},
        ],
    }
    let pending: AggregateDraft | undefined
    let apply!: (value: AggregateDraft) => void
    function Harness() {
        const [draft, setDraft] = useState(initial)
        useEffect(() => {
            apply = setDraft
        }, [])
        return (
            <AggregateSchemes
                unit={draft}
                onChange={(value) => {
                    pending = value
                }}
                images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
            />
        )
    }
    render(
        <MemoryRouter>
            <Harness />
        </MemoryRouter>,
    )
    const note = screen.getByRole('button', {name: 'Выноска опоры 1'})
    fireEvent.mouseDown(note, {button: 0, clientX: 10, clientY: 10})
    fireEvent.mouseMove(window, {clientX: 30, clientY: 40})
    fireEvent.mouseUp(window)
    expect(note).toHaveStyle({left: 'calc(100% + 24px)', top: '28px'})
    expect(pending).toBeDefined()
    act(() => apply(pending!))
    expect(note).toHaveStyle({left: 'calc(100% + 24px)', top: '28px'})
})

test('убирает рамку текста по щелчку вне него и показывает при повторном выборе', async () => {
    const user = userEvent.setup()
    const initial = {
        ...unit,
        shafts: [
            ...unit.shafts,
            {
                id: '__fp__',
                _texts: [
                    {id: 't', text: 'Подпись', placement: {functional: '(10%, 10%)(60%, 60%)'}},
                ],
            },
        ],
    }
    function Harness() {
        const [draft, setDraft] = useState(initial)
        return (
            <>
                <button>Вне схемы</button>
                <AggregateSchemes
                    unit={draft}
                    onChange={setDraft}
                    images={{functional: 'data:image/png;base64,YQ==', cinematic: ''}}
                />
            </>
        )
    }
    render(
        <MemoryRouter initialEntries={['/?dbSchemeType=text&dbSchemeElement_text=t']}>
            <Harness />
        </MemoryRouter>,
    )
    expect(screen.getByRole('button', {name: /Переместить текст/})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Вне схемы'}))
    expect(screen.queryByRole('button', {name: /Переместить текст/})).not.toBeInTheDocument()
    await user.click(screen.getByRole('textbox', {name: /Текст на схеме/}))
    expect(screen.getByRole('button', {name: /Переместить текст/})).toBeInTheDocument()
})
