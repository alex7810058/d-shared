import {act, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type {ComponentProps} from 'react'
import {expect, test, vi} from 'vitest'

import {defaultHierarchy, saveApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'

import {EquipmentSelect} from './EquipmentSelect'

test('заменяет подпись уровня, сохраняя значение и подпись самого оборудования', async () => {
    const user = {id: 813, login: 'test', name: 'Оператор'}
    const previous = useSessionStore.getState().user
    const props = {
        kind: 'aggregate',
        value: '12',
        options: [{value: '12', label: 'ДВ-8', identifier: 'dv8'}],
        onValueChange: vi.fn<(value: string) => void>(),
    } satisfies ComponentProps<typeof EquipmentSelect>
    useSessionStore.setState({user})
    const view = render(<EquipmentSelect {...props} />)
    try {
        expect(screen.getByRole('button', {name: 'Агрегат'})).toHaveTextContent('ДВ-8 (dv8)')
        act(() => {
            saveApplicationSettings(user.id, {hierarchy: {...defaultHierarchy, unit: 'Механизм'}})
        })
        expect(screen.getByRole('button', {name: 'Механизм'})).toHaveTextContent('ДВ-8 (dv8)')
        view.rerender(<EquipmentSelect {...props} label="Источник" />)
        expect(screen.getByRole('button', {name: 'Источник'})).toBeVisible()
        view.rerender(<EquipmentSelect {...props} kind="etalon" />)
        expect(screen.getByRole('button', {name: 'Эталон'})).toBeVisible()
        expect(props.onValueChange).not.toHaveBeenCalled()
        act(() => {
            saveApplicationSettings(user.id, {hierarchy: {...defaultHierarchy, unit: ''}})
        })
        view.rerender(<EquipmentSelect {...props} value="" />)
        const operator = userEvent.setup()
        await operator.click(screen.getByRole('button', {name: 'Агрегат'}))
        await operator.click(screen.getByRole('option', {name: 'ДВ-8 (dv8)'}))
        expect(props.onValueChange).toHaveBeenCalledWith('12')
    } finally {
        view.unmount()
        useSessionStore.setState({user: previous})
        saveApplicationSettings(user.id, {hierarchy: defaultHierarchy})
    }
})

test('после временной блокировки поиск не открывается повторно сам', async () => {
    const user = userEvent.setup()
    const props = {
        kind: 'aggregate',
        value: '',
        options: [{value: '1', label: 'Насос'}],
        onValueChange: vi.fn<(value: string) => void>(),
    } satisfies ComponentProps<typeof EquipmentSelect>
    const view = render(<EquipmentSelect {...props} />)
    const trigger = screen.getByRole('button', {name: 'Агрегат'})
    await user.click(trigger)
    await user.type(screen.getByRole('combobox', {name: 'Поиск агрегата'}), 'нас')
    view.rerender(<EquipmentSelect {...props} disabled />)
    expect(trigger).toBeDisabled()
    view.rerender(<EquipmentSelect {...props} />)
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('combobox', {name: 'Поиск агрегата'})).not.toBeInTheDocument()
})
