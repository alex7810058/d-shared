import {act, fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import type {RouteItem} from '../../../model/types'
import {newFalconFormFields, type FalconFormFields} from '../model/falcon-form'
import {newFalconItem, updateFalconItem} from '../utils/falcon-function'
import {FalconFunctionPanel} from './FalconFunctionPanel'

const props = () => ({
    item: null,
    busy: false,
    fulcrums: [1, 3],
    onSubmit: vi.fn<(fields: FalconFormFields) => void>(),
})

test('контекст направления Falcon задаёт опору вне конфигурации и направление новой функции', async () => {
    const input = props()
    render(
        <FalconFunctionPanel
            {...input}
            mode="add"
            initialContext={{fulcrumNo: 1001, direction: 'Axial'}}
        />,
    )
    expect(screen.getByRole('spinbutton', {name: 'Номер опоры'})).toHaveValue(1001)
    expect(screen.getByRole('combobox', {name: 'Направление'})).toHaveTextContent('Осевое')
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(input.onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({fulcrumNo: 1001, direction: 'Axial'}),
    )
})

test.each([[[]], [[1, 3]]])(
    'Falcon вводит номер опоры вне конфигурации %j и сохраняет профиль',
    async (fulcrums) => {
        const user = userEvent.setup()
        const input = {...props(), fulcrums}
        render(<FalconFunctionPanel {...input} mode="add" />)
        await user.click(screen.getByRole('combobox', {name: 'Тип измерения'}))
        await user.click(screen.getByRole('option', {name: 'Скаляр'}))
        await user.click(screen.getByRole('tab', {name: 'По номеру'}))
        const number = screen.getByRole('spinbutton', {name: 'Номер опоры'})
        expect(screen.getByRole('group', {name: 'Выбор опоры'})).toContainElement(number)
        await user.clear(number)
        await user.type(number, '1001')
        await act(async () => {
            fireEvent.submit(screen.getByRole('form'))
        })
        expect(input.onSubmit).toHaveBeenCalledWith(
            expect.objectContaining({
                fulcrumNo: 1001,
                inputKind: 'Scalar',
                mode: 'Bearing',
                size: 1,
                warnLimit: 6,
                alarmLimit: 9,
            }),
        )
    },
)

test('новый Falcon начинает с прямого спектра 1 кГц и ограничивает фильтр огибающей частотой', async () => {
    const user = userEvent.setup()
    const input = props()
    render(<FalconFunctionPanel {...input} mode="add" />)
    const form = within(screen.getByRole('form'))
    const range = within(form.getByRole('group', {name: 'Частота диапазона'}))
    const highPass = range.getByRole('combobox', {name: 'Нижняя частота диапазона'})
    const upper = range.getByRole('combobox', {name: 'Верхняя частота диапазона'})
    expect(range.getAllByRole('combobox')).toEqual([highPass, upper])
    expect(highPass.parentElement).toBe(upper.parentElement)
    expect(highPass.parentElement).toHaveClass('grid-cols-2')
    const octave = form.getByRole('combobox', {name: 'Средняя частота 1/3 октавного фильтра'})
    expect(highPass).toBeEnabled()
    expect(octave).toBeDisabled()
    expect(octave).toHaveTextContent('—')
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(input.onSubmit).toHaveBeenLastCalledWith(
        expect.objectContaining({
            inputKind: 'Spectrum',
            mode: 'Ordinary',
            upperFreq: 1000,
            size: 800,
            avgCount: 4,
            overlap: 50,
            filterFreq: 0,
            warnLimit: 0,
            alarmLimit: 0,
        }),
    )
    await user.click(form.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Огибающая'}))
    expect(octave).toBeEnabled()
    expect(highPass).toBeEnabled()
    expect(form.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toHaveTextContent(
        '39,06 Гц',
    )
    expect(
        form.getByRole('combobox', {name: 'Средняя частота 1/3 октавного фильтра'}),
    ).toHaveTextContent('8 кГц')
    await user.click(form.getByRole('combobox', {name: 'Верхняя частота диапазона'}))
    await user.click(screen.getByRole('option', {name: '19,53 Гц'}))
    await user.click(form.getByRole('combobox', {name: 'Средняя частота 1/3 октавного фильтра'}))
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
        '1 кГц',
        '2 кГц',
        '3 кГц',
        '4 кГц',
    ])
    await user.click(screen.getByRole('option', {name: '4 кГц'}))
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(input.onSubmit).toHaveBeenLastCalledWith(
        expect.objectContaining({
            mode: 'Rounded',
            upperFreq: 19,
            filterFreq: 4,
        }),
    )
    await user.click(form.getByRole('combobox', {name: 'Верхняя частота диапазона'}))
    await user.click(screen.getByRole('option', {name: '78,12 Гц'}))
    expect(
        form.getByRole('combobox', {name: 'Средняя частота 1/3 октавного фильтра'}),
    ).toHaveTextContent('8 кГц')
    await user.click(form.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Прямой'}))
    expect(octave).toBeDisabled()
})

test('русские названия датчиков Falcon сохраняют приборные коды и выбор единиц', async () => {
    const user = userEvent.setup()
    const input = props()
    render(<FalconFunctionPanel {...input} mode="add" />)
    const sensor = screen.getByRole('combobox', {name: 'Тип датчика'})
    expect(sensor).toHaveTextContent(/^Акселерометр$/)
    const variants = [
        ['Датчик виброскорости', 3, 'Speed'],
        ['Акселерометр (AC)', 2, 'Accel'],
        ['Проксиметр (AC)', 5, 'Shift'],
        ['Акселерометр', 1, 'Accel'],
    ] as const
    for (const [name, code, units] of variants) {
        await user.click(sensor)
        await user.click(screen.getByRole('option', {name}))
        expect(sensor).toHaveTextContent(name)
        await act(async () => {
            fireEvent.submit(screen.getByRole('form'))
        })
        const saved = newFalconItem(input.onSubmit.mock.lastCall![0], 'TEST')
        expect(saved.measurementConfig.standard).toMatchObject({legacyScaleField: code, units})
    }
})

test('ручной сигнал использует прямой режим, а температура предлагает только пирометр', async () => {
    const user = userEvent.setup()
    const input = props()
    render(<FalconFunctionPanel {...input} mode="add" />)
    const form = within(screen.getByRole('form'))
    await user.click(form.getByRole('combobox', {name: 'Тип измерения'}))
    await user.click(screen.getByRole('option', {name: 'Сигнал'}))
    const mode = form.getByRole('combobox', {name: 'Режим измерения'})
    expect(mode).toBeDisabled()
    expect(mode).toHaveTextContent('Прямой')
    const sync = within(form.getByRole('group', {name: 'Синхронизация'}))
    expect(sync.getByRole('combobox', {name: 'Синхронизация'})).toBeEnabled()
    const vibration = sync.getByRole('combobox', {name: 'Вибрационный параметр'})
    expect(vibration).toBeDisabled()
    expect(vibration).toHaveTextContent('СКЗ')
    const lower = form.getByRole('combobox', {name: 'Нижняя частота диапазона'})
    expect(lower).toBeEnabled()
    expect(lower).toHaveTextContent(/^0 Гц$/)
    expect(form.getByRole('combobox', {name: 'Число усреднений'})).toHaveTextContent('1')
    expect(form.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toHaveTextContent(
        '40 кГц',
    )
    const warning = form.getByRole('spinbutton', {name: 'Предупредительная уставка'})
    const alarm = form.getByRole('spinbutton', {name: 'Аварийная уставка'})
    expect(warning).toBeDisabled()
    expect(alarm).toBeDisabled()
    await user.click(form.getByRole('combobox', {name: 'Тип измерения'}))
    await user.click(screen.getByRole('option', {name: 'Скаляр'}))
    expect(mode).toHaveTextContent('Дефект подшипника')
    expect(lower).toBeDisabled()
    const limits = within(form.getByRole('group', {name: 'Единицы и уставки'}))
    expect(limits.getByRole('combobox', {name: 'Единицы измерения'})).toBeInTheDocument()
    expect(limits.getByRole('spinbutton', {name: 'Предупредительная уставка'})).toHaveValue(6)
    expect(limits.getByRole('spinbutton', {name: 'Аварийная уставка'})).toHaveValue(9)
    expect(warning).toBeEnabled()
    expect(alarm).toBeEnabled()
    expect(form.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toBeDisabled()
    await user.click(form.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Вибрация'}))
    expect(form.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toBeEnabled()
    expect(form.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toHaveTextContent(
        '100 Гц',
    )
    expect(form.getByRole('spinbutton', {name: 'Предупредительная уставка'})).toHaveValue(3)
    expect(form.getByRole('spinbutton', {name: 'Аварийная уставка'})).toHaveValue(5)
    expect(lower).toBeEnabled()
    expect(vibration).toBeEnabled()
    await user.click(lower)
    await user.click(screen.getByRole('option', {name: '2 Гц'}))
    await user.click(vibration)
    await user.click(screen.getByRole('option', {name: 'Пик'}))
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    const saved = newFalconItem(input.onSubmit.mock.lastCall![0], 'TEST')
    expect(saved.measurementConfig.standard.legacyComment).toMatch(/\|2\|1$/u)
    await user.click(form.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Температура'}))
    expect(form.getByRole('combobox', {name: 'Тип датчика'})).toHaveTextContent('Пирометр')
    expect(lower).toBeDisabled()
    expect(vibration).toBeDisabled()
    expect(form.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toBeDisabled()
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(input.onSubmit).toHaveBeenLastCalledWith(
        expect.objectContaining({
            inputKind: 'Scalar',
            mode: 'Temp',
            units: 'Celsius',
            sensor: 7,
            size: 1,
            warnLimit: 60,
            alarmLimit: 80,
        }),
    )
})

test('при изменении уставки сохраняет настройки исторической функции Falcon', async () => {
    const user = userEvent.setup()
    const input = props()
    const item: RouteItem = {
        id: 51,
        tagAddr: 'old',
        sortOrder: 0,
        enabled: true,
        raw: {},
        measurementConfig: {
            standard: {
                fulcrumNo: 7,
                direction: 'Horz',
                inputKind: 'Scalar',
                mode: 'Rms',
                units: 'Speed',
                upperFreq: 1600,
                filterFreq: 3,
                size: 1,
                avgCount: 4,
                legacyScaleField: 3,
                legacyInputField: 50,
                legacySynchField: 33,
                legacyComment: 'История;|[3.000000/5.000000]|2|1',
            },
        },
    }
    render(<FalconFunctionPanel {...input} item={item} mode="edit" />)
    const form = within(screen.getByRole('form'))
    expect(form.getByRole('combobox', {name: 'Тип датчика'})).toHaveTextContent(
        'Датчик виброскорости',
    )
    const range = within(form.getByRole('group', {name: 'Частота диапазона'}))
    const lower = range.getByRole('combobox', {name: 'Нижняя частота диапазона'})
    expect(lower).toBeEnabled()
    expect(lower).toHaveTextContent(/^2 Гц$/)
    expect(form.getByRole('combobox', {name: 'Вибрационный параметр'})).toBeEnabled()
    expect(form.queryByText('Номер опоры')).not.toBeInTheDocument()
    expect(form.queryByText('Направление')).not.toBeInTheDocument()
    expect(form.getByText('Опора 7 · Горизонтальное')).toBeVisible()
    expect(form.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toHaveTextContent(
        '1,6 кГц',
    )
    const warning = form.getByRole('spinbutton', {name: 'Предупредительная уставка'})
    await user.clear(warning)
    await user.type(warning, '4')
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(input.onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
            fulcrumNo: 7,
            direction: 'Horz',
            upperFreq: 1600,
            filterFreq: 3,
            highPass: 2,
            vibrationKind: 1,
            warnLimit: 4,
            alarmLimit: 5,
            synchronized: true,
            sensor: 3,
            overlap: 50,
        }),
    )
})

test('сохраняет исходные настройки сигнала при правке имени и нормализует новый профиль', async () => {
    const user = userEvent.setup()
    const input = props()
    const item = {
        ...newFalconItem(
            {
                ...newFalconFormFields(1),
                inputKind: 'Signal',
                size: 4096,
                avgCount: 2,
                upperFreq: 40000,
                overlap: 50,
            },
            'TEST',
        ),
        id: 51,
        raw: {},
    }
    render(<FalconFunctionPanel {...input} item={item} mode="edit" />)
    const overlap = screen.getByRole('combobox', {name: 'Перекрытие'})
    expect(overlap).toBeEnabled()
    expect(overlap).toHaveTextContent(/^50%$/)
    const average = screen.getByRole('combobox', {name: 'Число усреднений'})
    expect(average).toBeDisabled()
    expect(average).toHaveTextContent(/^2$/)
    expect(input.onSubmit).not.toHaveBeenCalled()
    expect(item.measurementConfig.standard).toMatchObject({legacyInputField: 50, avgCount: 2})
    const name = screen.getByRole('textbox', {name: 'Имя в маршруте'})
    await user.clear(name)
    await user.type(name, 'Замер насоса')
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    const submitted = input.onSubmit.mock.lastCall?.[0]
    if (!submitted) throw new Error('Форма не передала правку имени.')
    expect(updateFalconItem(item, submitted)).toEqual({
        ...item,
        measurementConfig: {
            standard: {...item.measurementConfig.standard, displayName: 'Замер насоса'},
        },
    })
    await user.click(screen.getByRole('combobox', {name: 'Верхняя частота диапазона'}))
    await user.click(screen.getByRole('option', {name: '2 кГц'}))
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    const updatedProfile = input.onSubmit.mock.lastCall?.[0]
    if (!updatedProfile) throw new Error('Форма не передала правку профиля.')
    expect(updateFalconItem(item, updatedProfile)).toMatchObject({
        measurementConfig: {
            standard: {
                inputKind: 'Signal',
                legacyInputField: 50,
                analysisOverlapPercent: 50,
                upperFreq: 2000,
                avgCount: 1,
            },
        },
    })
})

test('при добавлении сигнала из выбранной функции берёт её перекрытие', () => {
    const templateItem = {
        ...newFalconItem(
            {...newFalconFormFields(1), inputKind: 'Signal', size: 4096, overlap: 75},
            'TEST',
        ),
        id: 51,
        raw: {},
    }
    render(<FalconFunctionPanel {...props()} templateItem={templateItem} mode="add" />)
    expect(screen.getByRole('combobox', {name: 'Перекрытие'})).toHaveTextContent(/^75%$/)
})

test('выбор ускорения в вибрационном скаляре задаёт 40 кГц, скорость возвращает 1 кГц', async () => {
    const user = userEvent.setup()
    const input = props()
    render(<FalconFunctionPanel {...input} mode="add" />)
    await user.click(screen.getByRole('combobox', {name: 'Тип измерения'}))
    await user.click(screen.getByRole('option', {name: 'Скаляр'}))
    await user.click(screen.getByRole('combobox', {name: 'Режим измерения'}))
    await user.click(screen.getByRole('option', {name: 'Вибрация'}))
    await user.click(screen.getByRole('combobox', {name: 'Единицы измерения'}))
    await user.click(screen.getByRole('option', {name: 'Виброускорение, м/с²'}))
    expect(screen.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toHaveTextContent(
        '40 кГц',
    )
    await act(async () => {
        fireEvent.submit(screen.getByRole('form'))
    })
    expect(input.onSubmit).toHaveBeenLastCalledWith(
        expect.objectContaining({
            mode: 'Rms',
            units: 'Accel',
            upperFreq: 40000,
            warnLimit: 20,
            alarmLimit: 40,
        }),
    )
    await user.click(screen.getByRole('combobox', {name: 'Единицы измерения'}))
    await user.click(screen.getByRole('option', {name: 'Виброскорость, мм/с'}))
    expect(screen.getByRole('combobox', {name: 'Верхняя частота диапазона'})).toHaveTextContent(
        '1 кГц',
    )
})
