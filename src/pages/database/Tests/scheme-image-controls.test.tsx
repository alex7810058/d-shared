import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {SchemeImageControls} from '../ui/schemes/SchemeImageControls'

test('поле выбора файла скрыто и открывается кнопкой', async () => {
    const user = userEvent.setup()
    render(<SchemeImageControls image="" onChange={vi.fn<(value: string) => void>()} />)
    const input = screen.getByLabelText('Загрузить изображение')
    expect(input).toHaveAttribute('hidden')
    const click = vi.spyOn(input, 'click')
    expect(screen.getByText('Изображение отсутствует')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Загрузить изображение'}))
    expect(click).toHaveBeenCalledOnce()
})
