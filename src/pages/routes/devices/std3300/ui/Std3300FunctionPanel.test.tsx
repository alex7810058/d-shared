import {act, fireEvent, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {editorConfigSchema} from '../../../model/editor-config'
import type {JsonObject, RouteItem} from '../../../model/types'
import {
    newStd3300FormFields,
    newStd3300MeasurementConfig,
    readStd3300FormFields,
    updateStd3300MeasurementConfig,
    type Std3300FormFields,
} from '../model/std3300-form'
import {Std3300FunctionPanel} from './Std3300FunctionPanel'

const handlers = () => ({
    onSubmit: vi.fn<(fields: Std3300FormFields) => void>(),

    onDraftChange: vi.fn<(fields: Std3300FormFields) => void>(),
})

test('подставляет опору и направление из выбранного узла и принимает ручной номер', async () => {
    const input = handlers()
    render(
        <Std3300FunctionPanel
            {...input}
            item={null}
            mode="add"
            busy={false}
            fulcrums={[3]}
            initialContext={{fulcrumNo: 77, direction: 'Axial'}}
        />,
    )
    expect(screen.getByRole('spinbutton', {name: 'Номер опоры'})).toHaveValue(77)
    expect(screen.getByRole('combobox', {name: 'Направление'})).toHaveTextContent('Осевое')
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(input.onSubmit).toHaveBeenCalledWith({...newStd3300FormFields(77), direction: 'Axial'})
})

function routeItem(config: JsonObject): RouteItem {
    return {
        id: 5,
        tagAddr: null,
        enabled: true,
        sortOrder: 0,
        measurementConfig: editorConfigSchema.parse(config),
        raw: {},
    }
}

test('создаёт прямой сигнал СТД-3300 с настройками Legacy', async () => {
    const input = handlers()
    render(<Std3300FunctionPanel {...input} item={null} mode="add" busy={false} fulcrums={[3]} />)
    expect(screen.getByRole('combobox', {name: 'Режим снятия:'})).toBeDisabled()
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(input.onSubmit).toHaveBeenCalledExactlyOnceWith(newStd3300FormFields(3))
    expect(newStd3300MeasurementConfig(newStd3300FormFields(3), 'special')).toEqual({
        special: {
            deviceType: 'STD3300',
            fulcrumNo: 3,
            direction: 'Horz',
            unitChannelNo: null,
            inputKind: 'Signal',
            mode: 'Ordinary',
            units: 'Accel',
            upperFreq: 16000,
            filterFreq: 2,
            size: 65536,
            avgCount: 0,
            scale: 'Linear',
            input: 'PlugAndPlay',
            signalValueType: 'Rms',
            synchronization: 'Free',
            warnLimit: 20,
            alarmLimit: 40,
        },
    })
})

test('показывает подписи Legacy и правит уставки без изменения частоты', async () => {
    const user = userEvent.setup()
    const input = handlers()
    const fields = {...newStd3300FormFields(4), upperFreq: 1234, filterFreq: 5}
    const item = routeItem(newStd3300MeasurementConfig(fields))
    render(<Std3300FunctionPanel {...input} item={item} mode="edit" busy={false} fulcrums={[]} />)
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Си1234п')
    expect(screen.getByRole('textbox', {name: 'Имя в анализаторе'})).toHaveValue('Опора№4:h')
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('')
    expect(screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'})).toHaveTextContent(
        '1.234 кГц',
    )
    expect(screen.getByRole('combobox', {name: 'Нижняя частота диапазона:'})).toHaveTextContent(
        '5 Гц',
    )
    expect(screen.getByRole('combobox', {name: 'Вход датчика:'})).toHaveTextContent('P&P(авто)')
    expect(screen.getByRole('combobox', {name: 'Единицы вычисл.:'})).toHaveTextContent(
        'Ускорение(м/c2)',
    )
    expect(screen.getByRole('combobox', {name: 'Тип вычислений:'})).toHaveTextContent(
        'СКЗ (среднеквадратичное значение сигнала',
    )
    const lower = screen.getByRole('spinbutton', {name: 'Нижняя (предупредительная)'})
    await user.clear(lower)
    await user.type(lower, '7')
    expect(input.onDraftChange).toHaveBeenLastCalledWith(
        expect.objectContaining({upperFreq: 1234, warnLimit: 7, alarmLimit: 40}),
    )
})

test('при смене скалярного режима показывает зависимые поля и отделяет смену режима от правки', async () => {
    const user = userEvent.setup()
    const input = handlers()
    const fields = {
        ...newStd3300FormFields(4),
        inputKind: 'Scalar',
        mode: 'WaveRms',
        units: 'Accel',
        upperFreq: 2000,
    } as const
    const config = newStd3300MeasurementConfig(fields, 'rms')
    const item = routeItem(config)
    render(<Std3300FunctionPanel {...input} item={item} mode="edit" busy={false} fulcrums={[]} />)
    expect(screen.getByRole('combobox', {name: 'Единицы вычисл.:'})).toBeEnabled()
    expect(screen.getByRole('combobox', {name: 'Нижняя частота диапазона:'})).toBeEnabled()
    expect(screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'})).toBeEnabled()
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('')
    await user.click(screen.getByRole('combobox', {name: 'Режим снятия:'}))
    for (const name of [
        'СКЗ (волна)',
        'Пик (волна)',
        'Размах (волна)',
        'СКЗ (абсолют.)',
        'Пик (абсолют.)',
    ]) {
        expect(screen.getByRole('option', {name})).toBeInTheDocument()
    }
    await user.click(screen.getByRole('option', {name: 'Частота (вращения)'}))
    expect(screen.queryByRole('combobox', {name: 'Верхняя частота диапазона:'})).toBeNull()
    expect(screen.getByRole('spinbutton', {name: 'Нижняя (предупредительная)'})).toBeDisabled()
    expect(input.onDraftChange).toHaveBeenCalledWith(
        expect.objectContaining({mode: 'Frequency', units: 'Unknown', warnLimit: 3, alarmLimit: 5}),
    )
})

test('правка исторической огибающей сохраняет скрытые поля и комментарий', () => {
    const body = {
        ...(newStd3300MeasurementConfig(newStd3300FormFields(4)).standard as JsonObject),
        mode: 'Rounded',
        frequencyComment: 'Подбор по опоре',
        machineData: {extra: [1, 2]},
    }
    const config = {standard: body}
    const item = routeItem(config)
    render(
        <Std3300FunctionPanel {...handlers()} item={item} mode="edit" busy={false} fulcrums={[]} />,
    )
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Подбор по опоре')
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveAttribute('readonly')
    const fields = readStd3300FormFields(item)
    expect(fields).toMatchObject({mode: 'Rounded', frequencyComment: 'Подбор по опоре'})
    if (!fields) throw new Error('Не удалось прочитать параметры тестовой функции')
    expect(updateStd3300MeasurementConfig(config, {...fields, alarmLimit: 42})).toEqual({
        standard: {...body, alarmLimit: 42},
    })
})

test('читает пояснение частоты из строки Legacy при отсутствии отдельного поля', () => {
    const body = {
        ...(newStd3300MeasurementConfig(newStd3300FormFields(4)).standard as JsonObject),
        legacyComment: '01гНС1 Си1000п;1кГц - СКЗ|[3/5]',
    }
    const item = routeItem({standard: body})
    render(
        <Std3300FunctionPanel {...handlers()} item={item} mode="edit" busy={false} fulcrums={[]} />,
    )
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('1кГц - СКЗ')
})

test('имя СТД-3300 сохраняется отдельно, шаблон даёт только параметры, а смена типа сбрасывает имя', async () => {
    const user = userEvent.setup()
    const input = handlers()
    const templateItem = routeItem({
        standard: {
            ...(newStd3300MeasurementConfig(newStd3300FormFields(2)).standard as JsonObject),
            displayName: 'Старое имя',
            frequencyComment: 'Обоснование',
            direction: 'Vert',
        },
    })
    render(
        <Std3300FunctionPanel
            {...input}
            item={null}
            templateItem={templateItem}
            mode="add"
            busy={false}
            fulcrums={[2]}
            usedChannels={2}
        />,
    )
    const name = screen.getByRole('textbox', {name: 'Имя в маршруте'})
    const analyzer = screen.getByRole('textbox', {name: 'Имя в анализаторе'})
    expect(name).toHaveValue('Си16000п')
    expect(analyzer).toHaveValue('Опора№2:v+h')
    expect(analyzer).toHaveAttribute('readonly')
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('')
    await user.clear(name)
    await user.type(name, 'Давление')
    await user.click(screen.getByRole('combobox', {name: 'Тип данных:'}))
    await user.click(screen.getByRole('option', {name: 'ПАРАМЕТР'}))
    expect(name).toHaveValue('СкRMS_Си_мм/с')
    expect(analyzer).toHaveValue('Опора№2:v+h')
    await user.clear(name)
    await user.type(name, 'Мой параметр')
    await act(async () => fireEvent.submit(screen.getByRole('form')))
    const [submitted] = input.onSubmit.mock.lastCall ?? []
    if (!submitted) throw new Error('Форма не передала параметры.')
    expect(newStd3300MeasurementConfig(submitted)).toMatchObject({
        standard: {displayName: 'Мой параметр'},
    })
})
