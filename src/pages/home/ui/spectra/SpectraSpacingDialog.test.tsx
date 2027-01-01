import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {SpectraSpacingDialog} from './SpectraSpacingDialog'

test('подтверждает целое значение с шагом поля в один пиксель', async () => {
    const user = userEvent.setup()
    const onApply = vi.fn<(value: number) => void>()
    const onClose = vi.fn<() => void>()
    render(<SpectraSpacingDialog value={12} onApply={onApply} onClose={onClose} />)
    const field = screen.getByRole('spinbutton', {name: 'Шаг по оси Z, пикселей'})
    expect(field).toHaveValue(12)
    expect(field).toHaveAttribute('step', '1')
    await user.clear(field)
    await user.type(field, '13')
    await user.click(screen.getByRole('button', {name: 'ОК'}))
    await waitFor(() => expect(onApply).toHaveBeenCalledWith(13))
    expect(onClose).toHaveBeenCalledOnce()
})

test('не применяет значение вне диапазона и отменяет изменения', async () => {
    const user = userEvent.setup()
    const onApply = vi.fn<(value: number) => void>()
    const onClose = vi.fn<() => void>()
    render(<SpectraSpacingDialog value={12} onApply={onApply} onClose={onClose} />)
    const field = screen.getByRole('spinbutton', {name: 'Шаг по оси Z, пикселей'})
    await user.clear(field)
    await user.type(field, '51')
    await user.click(screen.getByRole('button', {name: 'ОК'}))
    expect(onApply).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(onClose).toHaveBeenCalledOnce()
    expect(onApply).not.toHaveBeenCalled()
})
