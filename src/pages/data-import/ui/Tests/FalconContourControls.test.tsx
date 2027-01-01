import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {FalconContourControls} from '../FalconContourControls'

test('выбирает контур опоры и добавляет его без сохранённого маршрута', async () => {
    const add = vi.fn<(mode: 31 | 32, pointNo: number) => void>()
    render(<FalconContourControls unitSelected entries={[]} onAdd={add} />)
    await userEvent.click(screen.getByRole('tab', {name: 'Опора'}))
    const point = screen.getByRole('spinbutton', {name: 'Номер опоры'})
    await userEvent.clear(point)
    await userEvent.type(point, '2')
    await userEvent.click(screen.getByRole('button', {name: 'Добавить контур'}))
    expect(add).toHaveBeenCalledWith(31, 2)
})
