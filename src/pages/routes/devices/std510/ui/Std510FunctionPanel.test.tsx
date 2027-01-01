import {act, fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {toast} from 'sonner'
import {expect, test, vi} from 'vitest'

import type {RouteItem} from '../../../model/types'
import type {Std510FormFields} from '../model/std510-form'
import {Std510FunctionPanel} from './Std510FunctionPanel'

test('контекст направления СТД-510 задаёт опору вне конфигурации и направление новой функции', async () => {
    const submit = vi.fn<(fields: Std510FormFields) => void>()
    render(
        <Std510FunctionPanel
            item={null}
            mode="add"
            busy={false}
            fulcrums={[2]}
            initialContext={{fulcrumNo: 1001, direction: 'Axial'}}
            onSubmit={submit}
        />,
    )
    expect(screen.getByRole('spinbutton', {name: 'Номер опоры'})).toHaveValue(1001)
    expect(screen.getByRole('combobox', {name: 'Направление измерения'})).toHaveTextContent(
        'Осевое',
    )
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({fulcrumNo: 1001, direction: 'Axial'}),
    )
})

test('добавляет огибающую СТД-510 с подписями и параметрами Legacy', async () => {
    const user = userEvent.setup()
    const submit = vi.fn<(fields: Std510FormFields) => void>()
    render(
        <Std510FunctionPanel
            item={null}
            mode="add"
            busy={false}
            fulcrums={[2, 7]}
            onSubmit={submit}
        />,
    )
    const form = within(screen.getByRole('form'))
    const name = form.getByRole('textbox', {name: 'Имя в маршруте'})
    expect(form.queryByRole('textbox', {name: 'Имя в анализаторе'})).not.toBeInTheDocument()
    expect(name).toHaveValue('Си1000п')
    expect(form.getByRole('textbox', {name: 'Комментарий к выбору частоты'})).toHaveValue('')
    expect(form.getByText('Тип данных')).toBeInTheDocument()
    await user.clear(name)
    await user.type(name, 'Новый замер')
    expect(form.getByRole('combobox', {name: 'Единицы вычисления'})).toBeInTheDocument()
    expect(form.queryByLabelText('Нижняя уставка')).not.toBeInTheDocument()
    expect(form.queryByLabelText('Верхняя уставка')).not.toBeInTheDocument()
    await user.click(form.getByRole('combobox', {name: 'Номер опоры'}))
    await user.click(screen.getByRole('option', {name: '7'}))
    const mode = form.getByRole('combobox', {name: 'Режим снятия'})
    expect(mode).toHaveTextContent('Нет')
    await user.click(mode)
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    expect(name).toHaveValue('Новый замер')
    expect(form.getByRole('combobox', {name: 'Единицы вычисления'})).toBeDisabled()
    expect(form.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toBeDisabled()
    const lower = form.getByRole('combobox', {name: 'Нижняя частота диапазона'})
    expect(lower).toBeDisabled()
    expect(lower).toHaveTextContent('0,0 Гц')
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(submit).toHaveBeenCalledWith({
        fulcrumNo: 7,
        direction: 'Horz',
        mode: 'Rounded',
        units: 'Accel',
        upperFreq: 1000,
        filterFreq: 20,
        size: 8192,
        synchronized: false,
        customRouteName: 'Новый замер',
        comment: '',
        warnLimit: 20,
        alarmLimit: 40,
    })
})

test.each([[[]], [[2, 7]]])(
    'при конфигурации %j вводит номер опоры напрямую без потери настроек',
    async (fulcrums) => {
        const user = userEvent.setup()
        const submit = vi.fn<(fields: Std510FormFields) => void>()
        render(
            <Std510FunctionPanel
                item={null}
                mode="add"
                busy={false}
                fulcrums={fulcrums}
                onSubmit={submit}
            />,
        )
        await user.click(screen.getByRole('combobox', {name: 'Режим снятия'}))
        await user.click(screen.getByRole('option', {name: 'Огибающая'}))
        await user.click(screen.getByRole('tab', {name: 'По номеру'}))
        const number = screen.getByRole('spinbutton', {name: 'Номер опоры'})
        await user.clear(number)
        await user.type(number, '1001')
        await act(async () => {
            fireEvent.submit(screen.getByRole('form'))
        })
        expect(submit).toHaveBeenCalledWith(
            expect.objectContaining({
                fulcrumNo: 1001,
                mode: 'Rounded',
                upperFreq: 1000,
                filterFreq: 20,
                warnLimit: 20,
                alarmLimit: 40,
            }),
        )
    },
)

test.each(['', '0', '-2', '1.5'])(
    'отклоняет некорректный ручной номер «%s» с предупреждением',
    async (value) => {
        const warning = vi.spyOn(toast, 'warning').mockImplementation(() => 1)
        const user = userEvent.setup()
        const submit = vi.fn<(fields: Std510FormFields) => void>()
        render(
            <Std510FunctionPanel
                item={null}
                mode="add"
                busy={false}
                fulcrums={[2]}
                onSubmit={submit}
            />,
        )
        await user.click(screen.getByRole('tab', {name: 'По номеру'}))
        const number = screen.getByRole('spinbutton', {name: 'Номер опоры'})
        await user.clear(number)
        if (value) await user.type(number, value)
        await act(async () => {
            fireEvent.submit(screen.getByRole('form'))
        })
        expect(submit).not.toHaveBeenCalled()
        expect(warning).toHaveBeenCalledWith('Введите положительный целый номер опоры.')
        warning.mockRestore()
    },
)

test('для прямой виброскорости доступны две верхние частоты и три частоты фильтра', async () => {
    const user = userEvent.setup()
    const submit = vi.fn<(fields: Std510FormFields) => void>()
    render(
        <Std510FunctionPanel
            item={null}
            mode="add"
            busy={false}
            fulcrums={[1]}
            onSubmit={submit}
        />,
    )
    const form = within(screen.getByRole('form'))
    await user.click(form.getByRole('combobox', {name: 'Единицы вычисления'}))
    await user.click(screen.getByRole('option', {name: 'Скорость, мм/с'}))
    await user.click(form.getByRole('combobox', {name: 'Верхняя частота диапазона'}))
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        '1,0 кГц',
        '2,0 кГц',
    ])
    await user.click(screen.getByRole('option', {name: '2,0 кГц'}))
    expect(form.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Си2000п')
    await user.click(form.getByRole('combobox', {name: 'Нижняя частота диапазона'}))
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        '0,0 Гц',
        '0,5 Гц',
        '5,0 Гц',
    ])
    await user.click(screen.getByRole('option', {name: '0,5 Гц'}))
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({
            units: 'Speed',
            upperFreq: 2000,
            filterFreq: 0.5,
            warnLimit: 20,
            alarmLimit: 40,
        }),
    )
})

const storedItem = {
    id: 31,
    tagAddr: 'F04',
    enabled: true,
    sortOrder: 0,
    measurementConfig: {
        standard: {
            fulcrumNo: 4,
            direction: 'Vert',
            mode: 'Ordinary',
            units: 'Accel',
            upperFreq: 1000,
            filterFreq: 20,
            size: 16384,
            legacySynchField: 17,
            displayName: 'Прежнее имя',
            comment: 'Прежние настройки',
            warnLimit: 25,
        },
    },
    raw: {},
} satisfies RouteItem

test('показывает старые параметры и при редактировании оставляет опору и направление на месте', async () => {
    const submit = vi.fn<(fields: Std510FormFields) => void>()
    const props = {
        item: storedItem,
        busy: false,
        fulcrums: [2],
        onSubmit: submit,
    }
    const {rerender} = render(<Std510FunctionPanel {...props} mode="view" />)
    expect(screen.queryByRole('button', {name: 'Предпросмотр изменений'})).toBeNull()
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveProperty('readOnly', true)
    rerender(<Std510FunctionPanel {...props} mode="edit" />)
    const form = within(screen.getByRole('form'))
    expect(form.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Прежнее имя')
    expect(form.queryByRole('textbox', {name: 'Имя в анализаторе'})).not.toBeInTheDocument()
    expect(form.getByRole('combobox', {name: 'Номер опоры'})).toBeDisabled()
    expect(form.getByRole('combobox', {name: 'Направление измерения'})).toBeDisabled()
    expect(form.getByRole('combobox', {name: 'Нижняя частота диапазона'})).toHaveTextContent(
        '20,0 Гц',
    )
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({
            fulcrumNo: 4,
            direction: 'Vert',
            filterFreq: 20,
            synchronized: true,
            comment: 'Прежние настройки',
            warnLimit: 25,
            alarmLimit: null,
        }),
    )
})

test('новая функция получает применимые параметры образца без его имени и комментария', async () => {
    const submit = vi.fn<(fields: Std510FormFields) => void>()
    render(
        <Std510FunctionPanel
            item={null}
            templateItem={storedItem}
            mode="add"
            busy={false}
            fulcrums={[1, 4]}
            initialContext={{fulcrumNo: 1, direction: 'Vert'}}
            onSubmit={submit}
        />,
    )
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Си1000п')
    expect(screen.getByRole('textbox', {name: 'Комментарий к выбору частоты'})).toHaveValue('')
    expect(screen.getByRole('combobox', {name: 'Длина реализации'})).toHaveTextContent('16384')
    expect(screen.getByRole('combobox', {name: 'Нижняя частота диапазона'})).toHaveTextContent(
        '0,0 Гц',
    )
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({filterFreq: 0, warnLimit: 25}))
})

test('при выборе скорости СТД-510 сохраняет ранее выбранную допустимую нижнюю частоту', async () => {
    const user = userEvent.setup()
    const submit = vi.fn<(fields: Std510FormFields) => void>()
    render(
        <Std510FunctionPanel
            item={{
                ...storedItem,
                measurementConfig: {
                    standard: {
                        ...storedItem.measurementConfig.standard,
                        filterFreq: 0.5,
                    },
                },
            }}
            mode="edit"
            busy={false}
            fulcrums={[]}
            onSubmit={submit}
        />,
    )
    const lower = screen.getByRole('combobox', {name: 'Нижняя частота диапазона'})
    expect(lower).toBeDisabled()
    expect(lower).toHaveTextContent('0,5 Гц')
    await user.click(screen.getByRole('combobox', {name: 'Единицы вычисления'}))
    await user.click(screen.getByRole('option', {name: 'Скорость, мм/с'}))
    expect(lower).toBeEnabled()
    expect(lower).toHaveTextContent('0,5 Гц')
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({units: 'Speed', filterFreq: 0.5}))
})
