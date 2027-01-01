import {zodResolver} from '@hookform/resolvers/zod'
import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {FormProvider, useForm} from 'react-hook-form'
import {expect, test, vi} from 'vitest'

import {
    defaultAppearance,
    defaultRepairJobs,
    saveApplicationSettings,
} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {Button} from '@/shared/ui/button'

import {
    optionsForProfile,
    readOptions,
    type ApplicationOptions,
    type OptionsInput,
} from '../../model/application-options'
import {AppearanceFields} from '../AppearanceFields'

function DialogForm({
    initial,
    onSave,
}: {
    initial: ApplicationOptions
    onSave: (values: ApplicationOptions) => void
}) {
    const form = useForm<OptionsInput, unknown, ApplicationOptions>({
        defaultValues: initial,
        resolver: zodResolver(optionsForProfile(initial)),
    })
    return (
        <FormProvider {...form}>
            <form noValidate onSubmit={form.handleSubmit((values) => onSave(values))}>
                <AppearanceFields />
                <Button type="submit">ОК</Button>
            </form>
        </FormProvider>
    )
}

test('на вкладке «Вид» изменяются все цвета и шрифт, пороги доступны до включения генерации', async () => {
    const user = userEvent.setup()
    const initial = readOptions(421, false)
    const save = vi.fn<(values: ApplicationOptions) => void>()
    render(<DialogForm initial={initial} onSave={save} />)
    const colorLabels = [
        'Фон окна спектров',
        'Фон диалогов',
        'Фон остальных окон',
        'Фон активных меток',
        'Текст активных меток',
        'Фон неактивных меток',
        'Текст неактивных меток',
        'Гармоники',
    ]
    colorLabels.forEach((label, index) => {
        const input = screen.getByLabelText(label)
        fireEvent.change(input, {target: {value: `#00ee0${index}`}})
    })
    fireEvent.change(screen.getByLabelText('Гарнитура'), {target: {value: 'Arial'}})
    fireEvent.change(screen.getByLabelText('Размер, пт'), {target: {value: '12.5'}})
    for (const label of [
        'Полужирный',
        'Курсив',
        'Подчёркнутый',
        'Зачёркнутый',
        'Тренды сглаживания',
    ])
        await user.click(screen.getByRole('checkbox', {name: label}))
    const active = screen.getByRole('checkbox', {name: 'Генерация работ'})
    expect(active).not.toBeChecked()
    const probability = screen.getByLabelText('Мин. вероятность для работ')
    const strength = screen.getByLabelText('Мин. сила для работ')
    expect(probability).toBeEnabled()
    expect(strength).toBeEnabled()
    fireEvent.change(probability, {target: {value: '0,75 доли'}})
    fireEvent.change(strength, {target: {value: '-1'}})
    await user.click(active)
    await user.click(screen.getByRole('button', {name: 'ОК'}))
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    expect(save.mock.calls[0]?.[0]).toEqual({
        ...initial,
        appearance: {
            ...defaultAppearance,
            spectrumBackground: '#00ee00',
            dialogBackground: '#00ee01',
            windowBackground: '#00ee02',
            activeLabelBackground: '#00ee03',
            activeLabelText: '#00ee04',
            inactiveLabelBackground: '#00ee05',
            inactiveLabelText: '#00ee06',
            harmonicsColor: '#00ee07',
            fontFamily: 'Arial',
            fontSize: 12.5,
            bold: true,
            italic: true,
            underline: true,
            strikeout: true,
        },
        repairJobs: {auto: true, minPrb: 0.75, minStrength: -1},
        showSmoothed: false,
    })
})

test('сброс сразу меняет вид и работы, оставляет остальные вкладки и не отправляет форму', async () => {
    const id = 422
    const previous = useSessionStore.getState().user
    useSessionStore.setState({user: {id, login: 'operator', name: 'Оператор'}})
    saveApplicationSettings(id, {
        appearance: {...defaultAppearance, harmonicsColor: '#010203', bold: true, fontSize: 13},
        repairJobs: {auto: true, minPrb: 0.3, minStrength: 5},
    })
    const initial = readOptions(id, true)
    initial.hierarchy.house = 'Секция'
    initial.prognosis.maxDepth = 28
    const save = vi.fn<(values: ApplicationOptions) => void>()
    const view = render(<DialogForm initial={initial} onSave={save} />)
    try {
        const user = userEvent.setup()
        await user.click(screen.getByRole('button', {name: 'Сбросить'}))
        expect(save).not.toHaveBeenCalled()
        expect(screen.getByLabelText('Гармоники')).toHaveValue(defaultAppearance.harmonicsColor)
        expect(screen.getByLabelText('Размер, пт')).toHaveValue(defaultAppearance.fontSize)
        expect(screen.getByRole('checkbox', {name: 'Полужирный'})).not.toBeChecked()
        expect(screen.getByRole('checkbox', {name: 'Тренды сглаживания'})).not.toBeChecked()
        expect(screen.getByRole('checkbox', {name: 'Генерация работ'})).not.toBeChecked()
        const reset = {
            appearance: defaultAppearance,
            showSmoothed: false,
            repairJobs: defaultRepairJobs,
        }
        expect(readOptions(id, false)).toMatchObject(reset)
        await user.click(screen.getByRole('button', {name: 'ОК'}))
        await waitFor(() => expect(save).toHaveBeenCalledOnce())
        expect(save.mock.calls[0]?.[0]).toEqual({...initial, ...reset})
    } finally {
        view.unmount()
        useSessionStore.setState({user: previous})
    }
})
