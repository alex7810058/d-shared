import {fireEvent, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useState} from 'react'
import {expect, test} from 'vitest'

import type {EditorConfigFields} from '../../../model/editor-config'
import {Std500CalculationFields} from './Std500CalculationFields'

function Form({family}: {family?: 'STD500' | 'STD510' | 'STD3300'}) {
    const [body, setBody] = useState<EditorConfigFields>({
        deviceType: 'AudioCard',
        inputKind: 'Spectrum',
        mode: 'Ordinary',
        units: 'Accel',
        size: 1600,
        upperFreq: 1000,
        filterFreq: 0,
        avgCount: 4,
        fulcrumNo: 1,
        direction: 'Vert',
    })
    return (
        <Std500CalculationFields family={family} body={body} onChange={setBody} disabled={false} />
    )
}

test('выбранная расчётная функция СТД-500 использует типографику измерительной формы', () => {
    render(<Form />)

    expect(screen.getByRole('heading', {name: /Параметры функции расчёта/})).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toHaveClass('w-full', 'text-sm')
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveClass('w-full', 'text-sm')
    expect(screen.getByRole('spinbutton', {name: 'Верхняя частота, Гц'})).toHaveClass('text-sm')
})

test('показывает границы и гармонику для фазы, а для гармоник оборотной частоты — уставки', async () => {
    const user = userEvent.setup()
    render(<Form />)
    async function choose(label: string, option: string) {
        await user.click(screen.getByRole('combobox', {name: label}))
        await user.click(await screen.findByRole('option', {name: option}))
    }
    await choose('Тип измерения', 'Скаляр')
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toHaveTextContent('СКЗ')
    expect(screen.getByRole('spinbutton', {name: 'Нижняя уставка'})).toHaveValue(10)
    await choose('Режим измерения', 'Фаза')
    expect(screen.getByRole('combobox', {name: 'Единицы измерения'})).toHaveTextContent('Градусы')
    expect(screen.getByRole('spinbutton', {name: 'Верхняя граница расчёта, Гц'})).toHaveValue(50)
    await choose('Номер гармоники', '3')
    expect(screen.getByRole('combobox', {name: 'Номер гармоники'})).toHaveTextContent('3')
    await choose('Режим измерения', 'Гармоники оборотной частоты')
    expect(screen.queryByRole('combobox', {name: 'Номер гармоники'})).not.toBeInTheDocument()
    expect(screen.getByRole('spinbutton', {name: 'Верхняя уставка'})).toHaveValue(50)
    await choose('Тип измерения', 'Сигнал')
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Длина реализации'})).toHaveValue(8192)
    await choose('Единицы измерения', 'Перемещение (мм)')
    expect(screen.getByRole('combobox', {name: 'Единицы измерения'})).toHaveTextContent(
        'Перемещение (мм)',
    )
})

test('СТД-510 повторяет подписи, имя и размерности расчётной функции DiesSP', async () => {
    const user = userEvent.setup()
    render(<Form family="STD510" />)
    const name = screen.getByRole('textbox', {name: 'Имя в маршруте :'})
    expect(name).toHaveAttribute('readonly')
    expect(name).toHaveValue('Сп1000п')
    expect(screen.getByRole('group', {name: 'Параметры функции расчета.'})).toBeVisible()
    expect(screen.getByRole('heading', {name: 'Параметры функции расчета.'})).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Единицы измер.:'})).toHaveClass('w-full')
    expect(screen.getByText('Точное значение:')).toBeVisible()
    expect(screen.getByRole('textbox', {name: 'Комментарий:'})).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Единицы измер.:'})).toHaveTextContent(
        'Ускорение(м/c2)',
    )
    expect(screen.getByRole('combobox', {name: 'Варианты: Верхняя частота:'})).toHaveTextContent(
        '1000 Гц',
    )
    expect(screen.getByRole('spinbutton', {name: 'Частота фильтра:'})).toBeDisabled()
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(await screen.findByRole('option', {name: 'Огибающая'}))
    expect(name).toHaveValue('Сп500о8000.0')
    expect(screen.getByRole('combobox', {name: 'Варианты: Частота фильтра:'})).toHaveTextContent(
        '8000 Гц',
    )
    expect(screen.getByRole('spinbutton', {name: 'Частота фильтра:'})).toHaveAttribute('step', '1')
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(await screen.findByRole('option', {name: 'Полный'}))
    expect(screen.getByRole('combobox', {name: 'Единицы измер.:'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Длина реализации:'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Число усреднений:'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Верхняя частота:'})).toBeEnabled()
    await user.click(screen.getByRole('combobox', {name: 'Тип измерения'}))
    await user.click(await screen.findByRole('option', {name: 'Сигнал'}))
    expect(name).toHaveValue('Си1000п')
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Число усреднений:'})).toBeEnabled()
})

test('СТД-510 показывает отдельные уставки и границы расчета оборотной частоты', async () => {
    const user = userEvent.setup()
    render(<Form family="STD510" />)
    await user.click(screen.getByRole('combobox', {name: 'Тип измерения'}))
    await user.click(await screen.findByRole('option', {name: 'Скаляр'}))
    expect(screen.getByRole('group', {name: 'Уставки'})).toBeVisible()
    expect(screen.getByRole('spinbutton', {name: 'Нижняя:'})).toHaveValue(10)
    expect(screen.queryByText('Точное значение:')).not.toBeInTheDocument()
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(await screen.findByRole('option', {name: 'Фаза'}))
    expect(screen.getByRole('group', {name: 'Границы расчета оборотной частоты'})).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Единицы измер.:'})).toHaveTextContent('Град.')
    expect(screen.getByRole('spinbutton', {name: 'Нижняя:'})).toHaveValue(10)
    expect(screen.getByRole('spinbutton', {name: 'Верхняя:'})).toHaveValue(50)
    expect(screen.getByRole('spinbutton', {name: 'Нижняя:'})).toHaveAttribute('step', 'any')
    expect(screen.getByRole('combobox', {name: 'Номер гармоники:'})).toHaveTextContent('1')
    expect(screen.queryByRole('spinbutton', {name: 'Верхняя частота:'})).not.toBeInTheDocument()
})

test('СТД-3300 использует приборные частоты и длины, сохраняя блокировки DiesSP', async () => {
    const user = userEvent.setup()
    render(<Form family="STD3300" />)
    const freq = screen.getByRole('spinbutton', {name: 'Верхняя частота:'})
    const size = screen.getByRole('spinbutton', {name: 'Длина реализации:'})
    async function choose(label: string, option: string) {
        await user.click(screen.getByRole('combobox', {name: label}))
        await user.click(await screen.findByRole('option', {name: option}))
    }
    await choose('Варианты: Верхняя частота:', '32000 Гц')
    expect(freq).toHaveValue(32000)
    await choose('Режим измерения', 'Огибающая')
    expect(freq).toHaveValue(32000)
    expect(screen.getByRole('combobox', {name: 'Варианты: Верхняя частота:'})).toHaveTextContent(
        '500 Гц',
    )
    fireEvent.change(freq, {target: {value: '900'}})
    expect(freq).toHaveValue(900)
    expect(screen.getByRole('combobox', {name: 'Варианты: Верхняя частота:'})).toHaveTextContent(
        '500 Гц',
    )
    await user.click(screen.getByRole('combobox', {name: 'Варианты: Верхняя частота:'}))
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        '200 Гц',
        '500 Гц',
        '1000 Гц',
    ])
    await user.keyboard('{Escape}')
    await choose('Режим измерения', 'Полный')
    expect(size).toBeDisabled()
    expect(size).toHaveValue(1600)
    expect(freq).toHaveValue(900)
    expect(screen.getByRole('combobox', {name: 'Варианты: Верхняя частота:'})).toHaveTextContent(
        '8000 Гц',
    )
    expect(screen.getByRole('combobox', {name: 'Единицы измер.:'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Число усреднений:'})).toBeDisabled()
    await choose('Тип измерения', 'Сигнал')
    expect(screen.getByRole('combobox', {name: 'Режим измерения'})).toBeDisabled()
    expect(screen.getByRole('spinbutton', {name: 'Число усреднений:'})).toBeEnabled()
    expect(freq).toHaveValue(900)
    expect(size).toHaveValue(1600)
    expect(screen.getByRole('combobox', {name: 'Варианты: Длина реализации:'})).toHaveTextContent(
        '16384',
    )
    expect(screen.getByRole('combobox', {name: 'Варианты: Число усреднений:'})).toHaveTextContent(
        '1',
    )
    expect(screen.getByRole('spinbutton', {name: 'Число усреднений:'})).toHaveValue(4)
    await choose('Варианты: Длина реализации:', '65536')
    expect(size).toHaveValue(65536)
    await choose('Тип измерения', 'Скаляр')
    expect(screen.getByRole('group', {name: 'Уставки'})).toBeVisible()
    await choose('Режим измерения', 'Фаза')
    expect(screen.getByRole('group', {name: 'Границы расчета оборотной частоты'})).toBeVisible()
    await choose('Номер гармоники:', '5')
    expect(screen.getByRole('combobox', {name: 'Номер гармоники:'})).toHaveTextContent('5')
    fireEvent.change(screen.getByRole('spinbutton', {name: 'Нижняя:'}), {target: {value: '14.5'}})
    await choose('Режим измерения', 'СКЗ')
    expect(screen.getByRole('spinbutton', {name: 'Нижняя:'})).toHaveValue(14.5)
    await choose('Режим измерения', 'Фаза')
    expect(screen.getByRole('spinbutton', {name: 'Нижняя:'})).toHaveValue(10)
    expect(screen.getByRole('combobox', {name: 'Номер гармоники:'})).toHaveTextContent('1')
    await choose('Тип измерения', 'Спектр')
    expect(screen.getByRole('spinbutton', {name: 'Верхняя частота:'})).toHaveValue(900)
    expect(screen.getByRole('spinbutton', {name: 'Длина реализации:'})).toHaveValue(65536)
    expect(screen.getByRole('combobox', {name: 'Варианты: Длина реализации:'})).toHaveTextContent(
        '800',
    )
})
