import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {loadAggregateScheme} from '@/entities/aggregate'
import {queryKeys} from '@/shared/api'
import {useSchemeSelection} from '@/shared/lib/scheme-selection'
import {Button} from '@/shared/ui/button'

import {SchemeActionsContext} from '../model/scheme-actions'
import {DiagnosisScheme} from './DiagnosisScheme'

const area = (functional: string) => ({functional, cinematic: '(50%, 50%)(70%, 60%)'})
const row = {
    id: 12,
    name: 'Насос',
    deleted_at: null,
    blocks: [{id: 'b', name: 'Двигатель', placement: area('(0,0)(360,180)')}],
    fulcrums: [{id: 'f', number: 1, shaft: 's', placement: area('(10%,10%)(25%,30%)')}],
    shafts: [
        {id: 's', block: 'b', name: 'Ротор', placement: area('(40,20)(200,60)')},
        {id: 'other', block: 'b', name: 'Без разметки'},
        {id: '__fp__', _texts: [{id: 'txt', text: 'Вход', placement: area('(20,120)(80,150)')}]},
    ],
    supplements: [{id: 'w', shaft: 's', type: 'wheel', placement: area('(30%,30%)(40%,50%)')}],
    transmissions: [{id: 't', block: 'b', name: 'Муфта', placement: area('(220,40)(280,100)')}],
}
const parameter = {name: 'Скорость', value: 1, low: null, high: null, fulcrumNumber: 1}
const parameters = [
    {...parameter, schemeTarget: {kind: 'fulcrum' as const, id: 'f'}},
    {...parameter, name: 'Частота', schemeTarget: {kind: 'shaft' as const, id: 's'}},
]
async function setup(configuration = row) {
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    const data = await loadAggregateScheme(12, [configuration], {
        functional: 'one.png',
        cinematic: 'two.png',
    })
    client.setQueryData(queryKeys.home.aggregateScheme(12), {
        ...data,
        configurationRows: [configuration],
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(34, -54, 200, 100),
    )
    const onSpectra = vi.fn<(number: number, envelope: boolean) => void>()
    const actions = {
        showProperties: vi.fn<(target: unknown) => void>(),
        renderProperties: vi.fn<(context: {showFulcrumParameters: (id: string) => void}) => null>(
            () => null,
        ),
        saveAnnotation: vi.fn<() => Promise<boolean>>(async () => true),
        saving: false,
    }
    render(
        <QueryClientProvider client={client}>
            <SchemeActionsContext.Provider value={actions}>
                <DiagnosisScheme
                    uid={12}
                    blocks={[]}
                    parameters={parameters}
                    parameterCoverage="all"
                    onSpectra={onSpectra}
                />
            </SchemeActionsContext.Provider>
        </QueryClientProvider>,
    )
    loadImage('Функциональная схема')
    return {user: userEvent.setup(), onSpectra, actions}
}
function loadImage(name: string) {
    const img = screen.getByAltText(name)
    Object.defineProperties(img, {naturalWidth: {value: 400}, naturalHeight: {value: 200}})
    fireEvent.load(img)
}
const button = (name: string) => screen.getByRole('button', {name})
async function menu(name: string) {
    fireEvent.contextMenu(button(name))
    return within(await screen.findByRole('menu'))
}
afterEach(() => {
    localStorage.removeItem('diez.scheme.kind')
    vi.restoreAllMocks()
    useSchemeSelection.setState({kind: null})
})
test('Щелчок выделяет всю область. На фоне выбор сбрасывается, параметры не открываются', async () => {
    const {user} = await setup()
    await user.click(button('Опора 1'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('Опора 1')).toHaveAttribute('aria-pressed', 'true')
    expect(button('Опора 1')).toHaveStyle({left: '10%', top: '10%', width: '15%', height: '20%'})
    await user.click(screen.getByAltText('Функциональная схема'))
    expect(button('Опора 1')).toHaveAttribute('aria-pressed', 'false')
    expect(button('Ротор')).toHaveStyle({left: '10%', top: '10%', width: '40%', height: '20%'})
    expect(screen.queryByRole('button', {name: 'Без разметки'})).toBeNull()
    await user.click(screen.getByText('Кинематическая'))
    loadImage('Кинематическая схема')
    expect(button('Ротор')).toHaveStyle({left: '50%', top: '50%', width: '20%', height: '10%'})
})
test.each(['Ротор', 'Муфта', 'Колесо'])('Меню детали без дефекта — %s', async (name) => {
    const {user} = await setup()
    const actions = await menu(name)
    expect(actions.getAllByRole('menuitem').map((i) => i.textContent)).toEqual([
        'Параметры',
        'Свойства',
    ])
    expect(actions.getAllByRole('separator')).toHaveLength(1)
    await user.click(actions.getByText('Параметры'))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByText(name)).toBeInTheDocument()
    expect(dialog.queryByText('Скорость')).toBeNull()
    expect(dialog.queryAllByText('Частота')).toHaveLength(name === 'Ротор' ? 1 : 0)
})
test('Опора различает параметры детали и все назначения по её измерениям', async () => {
    const {user} = await setup()
    const actions = await menu('Опора 1')
    expect(actions.getAllByRole('menuitem').map((i) => i.textContent)).toEqual([
        'Спектры',
        'Спектры огиб.',
        'Параметры',
        'Все параметры',
        'Свойства',
    ])
    await user.click(actions.getByText('Параметры'))
    expect(await screen.findByText('Скорость')).toBeInTheDocument()
    expect(screen.queryByText('Частота')).toBeNull()
    await user.keyboard('{Escape}')
    await user.click((await menu('Опора 1')).getByText('Все параметры'))
    expect(await screen.findByText('Скорость')).toBeInTheDocument()
    expect(screen.getByText('Частота')).toBeInTheDocument()
})
test('Выноска и опора вызывают спектры с одним номером, выноска без параметров', async () => {
    const {user, onSpectra} = await setup()
    const note = await menu('Выноска опоры 1')
    expect(note.queryByText('Параметры')).toBeNull()
    expect(note.getByRole('menuitemcheckbox', {name: 'Выноска'})).toBeChecked()
    expect(note.getByText('Удалить')).toHaveAttribute('data-disabled')
    await user.click(note.getByText('Спектры огиб.'))
    expect(onSpectra).toHaveBeenLastCalledWith(1, true)
    await user.click((await menu('Опора 1')).getByText('Спектры'))
    expect(onSpectra).toHaveBeenLastCalledWith(1, false)
})
test('Схема открывает свойства размеченного блока без команды копирования', async () => {
    const {user, actions: commands} = await setup()
    const actions = await menu('Двигатель')
    expect(actions.getAllByRole('menuitem').map((i) => i.textContent)).toEqual([
        'Вырезать',
        'Удалить',
        'Свойства',
    ])
    expect(actions.getAllByRole('separator')).toHaveLength(1)
    for (const name of ['Вырезать', 'Удалить'])
        expect(actions.getByText(name)).toHaveAttribute('data-disabled')
    await user.click(actions.getByText('Свойства'))
    expect(commands.showProperties).toHaveBeenCalledWith({kind: 'block', id: 'b'})
})

test('Свойства вызываются для области меню, двойной щелчок не открывает список параметров', async () => {
    const {user, actions} = await setup()
    await user.click((await menu('Ротор')).getByText('Свойства'))
    expect(actions.showProperties).toHaveBeenLastCalledWith({kind: 'shaft', id: 's'})
    await user.dblClick(button('Опора 1'))
    expect(actions.showProperties.mock.lastCall?.[0]).toEqual({kind: 'fulcrum', id: 'f'})
    await user.dblClick(button('Выноска опоры 1'))
    expect(actions.showProperties).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).toBeNull()
})
test('Выноска переключает линию локально, текст сохраняется отдельно по ОК', async () => {
    const {user, actions} = await setup()
    await user.click((await menu('Выноска опоры 1')).getByText('Выноска'))
    expect(actions.saveAnnotation).not.toHaveBeenCalled()
    await user.dblClick(button('Вход'))
    await user.click(button('Отмена'))
    expect(actions.saveAnnotation).not.toHaveBeenCalled()
    const text = await menu('Вход')
    expect(text.queryByText('Спектры')).toBeNull()
    expect(text.queryByText('Выноска')).toBeNull()
    expect(text.getByText('Удалить')).toHaveAttribute('data-disabled')
    expect(text.getAllByRole('separator')).toHaveLength(1)
    await user.click(text.getByText('Свойства'))
    const field = await screen.findByRole('textbox')
    await user.clear(field)
    await user.type(field, 'Выход')
    await user.click(button('ОК'))
    expect(actions.saveAnnotation).toHaveBeenLastCalledWith({
        kind: 'text',
        id: 'txt',
        text: 'Выход',
    })
    expect(actions.saveAnnotation).toHaveBeenCalledTimes(1)
})

test('Отмена сохраняет черновик, Нет отбрасывает его при смене схемы', async () => {
    const {user, actions} = await setup()
    await user.click((await menu('Выноска опоры 1')).getByText('Выноска'))
    await user.click(screen.getByText('Кинематическая'))
    await user.click(button('Отмена'))
    expect(screen.getByAltText('Функциональная схема')).toBeInTheDocument()
    expect((await menu('Выноска опоры 1')).getByRole('menuitemcheckbox')).not.toBeChecked()
    await user.keyboard('{Escape}')
    await user.click(screen.getByText('Кинематическая'))
    await user.click(button('Нет'))
    loadImage('Кинематическая схема')
    await user.click(screen.getByText('Функциональная'))
    loadImage('Функциональная схема')
    expect((await menu('Выноска опоры 1')).getByRole('menuitemcheckbox')).toBeChecked()
    expect(actions.saveAnnotation).not.toHaveBeenCalled()
})

test('Да меняет схему только после успешной записи, при ошибке остаётся черновик', async () => {
    const {user, actions} = await setup()
    actions.saveAnnotation.mockResolvedValueOnce(false)
    await user.click((await menu('Выноска опоры 1')).getByText('Выноска'))
    await user.click(screen.getByText('Кинематическая'))
    expect(actions.saveAnnotation).not.toHaveBeenCalled()
    await user.click(button('Да'))
    expect(actions.saveAnnotation).toHaveBeenCalledWith([
        {kind: 'note', id: 'f', scheme: 'functional', showArrow: false},
    ])
    expect(screen.getByAltText('Функциональная схема')).toBeInTheDocument()
    await user.click(button('Да'))
    expect(actions.saveAnnotation).toHaveBeenCalledTimes(2)
    expect(screen.getByAltText('Кинематическая схема')).toBeInTheDocument()
})

test('Переход из свойств опоры открывает все параметры и снимает выделение', async () => {
    const {user, actions} = await setup()
    await user.dblClick(button('Опора 1'))
    const context = actions.renderProperties.mock.lastCall?.[0]
    expect(context).toBeDefined()
    act(() => context?.showFulcrumParameters('f'))
    const list = within(await screen.findByRole('dialog'))
    expect(list.getByText('Скорость')).toBeInTheDocument()
    expect(list.getByText('Частота')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(button('Опора 1')).toHaveAttribute('aria-pressed', 'false')
})

test('Схема переключает обход блоков и пометок, Enter открывает свойства, Esc снимает выбор', async () => {
    const {user, actions} = await setup()
    await user.click(button('Опора 1'))
    await user.keyboard('{Enter}')
    expect(actions.showProperties.mock.calls[0]?.[0]).toEqual({kind: 'fulcrum', id: 'f'})
    await user.tab()
    expect(button('Двигатель')).toHaveFocus()
    await user.keyboard('{Alt>}{Enter}{/Alt}')
    expect(actions.showProperties.mock.calls[1]?.[0]).toEqual({kind: 'block', id: 'b'})
    await user.keyboard(' ')
    await user.tab()
    expect(button('Вход')).toHaveFocus()
    await user.tab({shift: true})
    expect(button('Выноска опоры 1')).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(button('Выноска опоры 1')).toHaveAttribute('aria-pressed', 'false')
    await user.tab()
    expect(button('Вход')).not.toHaveFocus()
})

test('Смена вида запоминается и после повторного открытия', async () => {
    const {user} = await setup()
    await user.click(screen.getByText('Кинематическая'))
    expect(localStorage.getItem('diez.scheme.kind')).toBe('cinematic')
})

test('F6 ставит фокус в дерево, Shift+F6 возвращает его на схему и не мешает редактированию', async () => {
    const {user} = await setup()
    render(
        <aside aria-label="Дерево оборудования">
            <Button aria-current="true">Установка</Button>
        </aside>,
    )
    await user.click(button('Ротор'))
    await user.keyboard('{F6}')
    expect(button('Установка')).toHaveFocus()
    await user.keyboard('{Shift>}{F6}{/Shift}')
    expect(button('Ротор')).toHaveFocus()
    await user.dblClick(button('Вход'))
    const field = await screen.findByRole('textbox')
    await user.click(field)
    await user.keyboard('{F6}')
    expect(field).toHaveFocus()
})

test('Блоки без области не выводятся под схемой и пропускаются при обходе клавишей Tab', async () => {
    const empty = (id: string) => ({id, name: id, placement: area('')})
    const {user, actions} = await setup({
        ...row,
        blocks: [empty('Насос'), ...row.blocks, empty('Редуктор')],
    })
    expect(screen.queryByLabelText('Блоки без области на схеме')).toBeNull()
    for (const name of ['Редуктор', 'Насос'])
        expect(screen.queryByRole('button', {name})).toBeNull()
    await user.click(button('Ротор'))
    await user.tab()
    expect(button('Двигатель')).toHaveFocus()
    await user.tab({shift: true})
    expect(button('Двигатель')).toHaveFocus()
    await user.keyboard('{Escape}{Enter}')
    expect(actions.showProperties).not.toHaveBeenCalled()
    await user.click(button('Ротор'))
    await user.keyboard('{Escape}{Alt>}{Enter}{/Alt}')
    expect(actions.showProperties).not.toHaveBeenCalled()
})
