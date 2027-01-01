import {act, fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import type {Std3300NativeChange} from '../api/std3300-native-editor'
import {Std3300NativeScalarForm} from './Std3300NativeScalarForm'

test('показывает границы диапазона в герцах и сохраняет числовое значение', async () => {
    const user = userEvent.setup()
    const submit = vi.fn<(change: Std3300NativeChange) => void>()
    render(
        <Std3300NativeScalarForm
            formId="scalar"
            scalar={{
                ordinal: 0,
                nativeStartSlot: 0,
                nativeSlotCount: 1,
                mode: 'WaveRms',
                modeEditable: false,
                units: 'Speed',
                unitsEditable: true,
                filterFrequency: 2,
                filterFrequencyEditable: true,
                upperFrequency: 1000,
                upperFrequencyEditable: true,
            }}
            disabled={false}
            onDirty={() => {}}
            onSubmit={submit}
        />,
    )

    const form = screen.getByRole('form', {name: 'Нативные параметры СТД-3300'})
    const lower = within(form).getByRole('combobox', {name: 'Нижняя частота диапазона'})
    const upper = within(form).getByRole('combobox', {name: 'Верхняя частота диапазона'})
    expect(lower).toHaveTextContent(/^2 Гц$/)
    expect(upper).toHaveTextContent(/^1000 Гц$/)
    await user.click(upper)
    await user.click(screen.getByRole('option', {name: '2000 Гц'}))
    await act(async () => {
        fireEvent.submit(form)
    })
    expect(submit).toHaveBeenCalledWith({ordinal: 0, upperFrequency: 2000})
})
