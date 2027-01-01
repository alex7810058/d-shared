import {fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import type {BearingAnalogItem} from '../model/bearing-analog-search'
import {BearingAnalogPanel} from '../ui/BearingAnalogPanel'

afterEach(() => vi.restoreAllMocks())

const innerDiameter = 'Внутренний диаметр, мм'
const outerDiameter = 'Внешний диаметр, мм'
const numberError = 'Проверьте число'
const sources = [
    {source: 'catalog', onClose: vi.fn<() => void>()},
    {source: 'configuration'},
] as const

const items: readonly BearingAnalogItem[] = [
    {id: 1, name: 'Модель А', path: null, details: {kind: 'rolling', d_in_mm: 25.5, d_out_mm: 50}},
    {id: 2, name: 'Модель Б', path: null, details: {kind: 'rolling', d_in_mm: 30, d_out_mm: 60}},
    {id: 3, name: 'Модель В', path: null, details: {kind: 'slide'}},
]

function resultNames() {
    const results = within(screen.getByRole('region', {name: 'Результаты поиска аналогов'}))
    return results.queryAllByRole('button').map((button) => button.textContent)
}

function enterUnfinishedNumber(input: HTMLInputElement) {
    // У незавершённого числа в браузере value пустое, но validity.badInput установлено.
    const badInput = vi.spyOn(input.validity, 'badInput', 'get').mockReturnValue(true)
    fireEvent.input(input, {target: {value: ''}})
    return badInput
}

test('в рабочей базе клик по аналогу по-прежнему сразу передаёт модель в конфигурацию', async () => {
    const user = userEvent.setup()
    const select = vi.fn<(item: BearingAnalogItem) => void>()
    render(<BearingAnalogPanel items={items} source="configuration" onSelect={select} />)
    await user.click(screen.getByRole('button', {name: 'Модель Б'}))
    expect(select).toHaveBeenCalledExactlyOnceWith(items[1])
    expect(screen.queryByRole('button', {name: 'Применить'})).not.toBeInTheDocument()
})

test.each(sources)(
    'переключает класс и обновляет выдачу при нажатии стрелок ($source)',
    async (options) => {
        const user = userEvent.setup()
        render(<BearingAnalogPanel items={items} {...options} onSelect={() => {}} />)
        const classes = within(screen.getByRole('tablist', {name: 'Класс подшипников для поиска'}))
        const rolling = classes.getByRole('tab', {name: 'Качения'})
        const slide = classes.getByRole('tab', {name: 'Скольжения'})

        await user.tab()
        expect(rolling).toHaveFocus()
        expect(rolling).toHaveAttribute('aria-selected', 'true')
        expect(resultNames()).toEqual(['Модель А', 'Модель Б'])

        await user.keyboard('{ArrowRight}')
        expect(slide).toHaveFocus()
        expect(slide).toHaveAttribute('aria-selected', 'true')
        expect(resultNames()).toEqual(['Модель В'])

        await user.keyboard('{ArrowLeft}')
        expect(rolling).toHaveFocus()
        expect(rolling).toHaveAttribute('aria-selected', 'true')
        expect(resultNames()).toEqual(['Модель А', 'Модель Б'])

        await user.tab()
        expect(screen.getByRole('checkbox', {name: `Учитывать ${innerDiameter}`})).toHaveFocus()
    },
)

test.each(sources)(
    'поясняет незавершённый ввод и возобновляет выдачу после правки ($source)',
    async (options) => {
        const user = userEvent.setup()
        render(<BearingAnalogPanel items={items} {...options} onSelect={() => {}} />)
        const inner = screen.getByRole<HTMLInputElement>('spinbutton', {name: innerDiameter})
        const outer = screen.getByRole<HTMLInputElement>('spinbutton', {name: outerDiameter})

        const innerBadInput = enterUnfinishedNumber(inner)
        expect(inner).toHaveAccessibleDescription(numberError)
        expect(resultNames()).toEqual([])

        const outerBadInput = enterUnfinishedNumber(outer)
        expect(outer).toHaveAccessibleDescription(numberError)
        innerBadInput.mockRestore()
        fireEvent.input(inner, {target: {value: ''}})
        expect(inner).not.toHaveAccessibleDescription()
        expect(resultNames()).toEqual([])

        outerBadInput.mockRestore()
        fireEvent.input(outer, {target: {value: '50'}})
        expect(outer).not.toHaveAccessibleDescription()
        expect(resultNames()).toEqual(['Модель А'])

        enterUnfinishedNumber(inner).mockRestore()
        await user.click(inner)
        await user.paste('25,5')
        expect(inner).toHaveValue(25.5)
        expect(inner).not.toHaveAccessibleDescription()
        expect(resultNames()).toEqual(['Модель А'])
    },
)

test.each(sources)(
    'учитывает незавершённый ввод только для включённого поля текущего класса ($source)',
    async (options) => {
        const user = userEvent.setup()
        render(<BearingAnalogPanel items={items} {...options} onSelect={() => {}} />)
        const inner = screen.getByRole<HTMLInputElement>('spinbutton', {name: innerDiameter})
        const outer = screen.getByRole('spinbutton', {name: outerDiameter})
        const useInner = screen.getByRole('checkbox', {name: `Учитывать ${innerDiameter}`})
        fireEvent.input(inner, {target: {value: '30'}})
        fireEvent.input(outer, {target: {value: '50'}})

        const badInput = enterUnfinishedNumber(inner)
        expect(resultNames()).toEqual([])
        await user.click(useInner)
        expect(inner).not.toHaveAccessibleDescription()
        expect(resultNames()).toEqual(['Модель А'])
        await user.click(useInner)
        expect(inner).toHaveAccessibleDescription(numberError)
        expect(resultNames()).toEqual([])

        await user.click(screen.getByRole('tab', {name: 'Скольжения'}))
        badInput.mockRestore()
        expect(resultNames()).toEqual(['Модель В'])
        await user.click(screen.getByRole('tab', {name: 'Качения'}))
        const newInner = screen.getByRole('spinbutton', {name: innerDiameter})
        expect(newInner).toHaveValue(null)
        expect(newInner).not.toHaveAccessibleDescription()
        expect(screen.getByRole('spinbutton', {name: outerDiameter})).toHaveValue(50)
        expect(resultNames()).toEqual(['Модель А'])
    },
)
