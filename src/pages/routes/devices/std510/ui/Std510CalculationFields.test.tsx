import {render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import type {CalculationSignal} from '../model/std510-calculation'
import {Std510CalculationFields} from './Std510CalculationFields'

const direct: CalculationSignal = {
    mode: 'Ordinary',
    size: 8192,
    input: 'PlugAndPlay',
    units: 'Accel',
    direction: 'Horz',
    fulcrumNo: 1,
    inputKind: 'Signal',
    upperFreq: 1000,
    deviceType: 'STD510',
    filterFreq: 0,
    avgCount: 1,
}

test('показывает подписи и доступные значения расчётного сигнала из DiesSP', async () => {
    const user = userEvent.setup()
    const change = vi.fn<(signal: CalculationSignal) => void>()
    render(<Std510CalculationFields signal={direct} disabled={false} onChange={change} />)
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте :'})).toHaveValue('Си1000п')
    expect(screen.getByRole('combobox', {name: 'Тип'})).toHaveTextContent('Сигнал')
    expect(screen.getByRole('combobox', {name: 'Тип'})).toBeDisabled()
    expect(screen.getByRole('combobox', {name: 'Режим'})).toHaveTextContent('Прямой')
    expect(screen.getByRole('combobox', {name: 'Режим'})).toBeDisabled()
    expect(screen.getByRole('heading', {name: 'Параметры функции расчета.'})).toBeVisible()
    expect(screen.getByText('Тип', {selector: 'label'})).toBeVisible()
    expect(screen.getByText('Точное значение:')).toBeVisible()
    expect(screen.getByRole('textbox', {name: 'Комментарий:'}).tagName).toBe('INPUT')
    expect(screen.getByRole('combobox', {name: 'Частота фильтра:'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Частота фильтра:'})).toBeDisabled()
    await user.click(screen.getByRole('combobox', {name: 'Число усреднений:'}))
    expect(
        within(screen.getByRole('listbox'))
            .getAllByRole('option')
            .map(({textContent}) => textContent),
    ).toEqual(['1', '2', '4', '8', '16'])
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('combobox', {name: 'Единицы измер.:'}))
    expect(
        within(screen.getByRole('listbox'))
            .getAllByRole('option')
            .map(({textContent}) => textContent),
    ).toEqual(['Ускорение(м/c2)', 'Скорость(мм/c)', 'Перемещение(мкм)'])
    await user.click(screen.getByRole('option', {name: 'Перемещение(мкм)'}))
    expect(change).toHaveBeenCalledWith({...direct, units: 'Shift'})
})

test('показывает частоты огибающей и блокирует поля полного сигнала как в DiesSP', async () => {
    const user = userEvent.setup()
    const {rerender} = render(
        <Std510CalculationFields
            signal={{...direct, mode: 'Rounded', upperFreq: 500, filterFreq: 8000}}
            disabled={false}
            onChange={() => {}}
            adding
        />,
    )
    expect(
        screen.getByRole('group', {name: 'Введите параметры для добавляемой функции'}),
    ).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Режим'})).toHaveTextContent('Огибающая')
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте :'})).toHaveValue('Си500о8000.0')
    await user.click(screen.getByRole('combobox', {name: 'Верхняя частота:'}))
    expect(
        within(screen.getByRole('listbox'))
            .getAllByRole('option')
            .map(({textContent}) => textContent),
    ).toEqual(['200 Гц', '500 Гц', '1000 Гц'])
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('combobox', {name: 'Частота фильтра:'}))
    expect(
        within(screen.getByRole('listbox'))
            .getAllByRole('option')
            .map(({textContent}) => textContent),
    ).toEqual(['6300 Гц', '8000 Гц', '10000 Гц'])
    await user.keyboard('{Escape}')
    rerender(
        <Std510CalculationFields
            signal={{...direct, mode: 'Full'}}
            disabled={false}
            onChange={() => {}}
        />,
    )
    expect(screen.getByRole('combobox', {name: 'Режим'})).toHaveTextContent('Полный')
    expect(screen.getByRole('combobox', {name: 'Единицы измер.:'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Длина реализации:'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Число усреднений:'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Верхняя частота:'})).toBeEnabled()
})
