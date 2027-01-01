import {fireEvent, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {BearingFields} from '../ui/common/BearingFields'

vi.mock('@/features/catalog-tree', () => ({
    useElementCatalog: () => ({
        catalogs: [],
        items: Array.from({length: 127}, (_, i) => ({
            id: i + 1,
            name: 'Модель ' + (i + 1),
            path: 'Завод',
            details: {kind: 'rolling'},
        })),
    }),
}))

test('показывает подшипники порциями, ищет по всем карточкам и выбирает точный ID', async () => {
    const change = vi.fn<(key: string, value: unknown) => void>()
    const user = userEvent.setup()
    render(<BearingFields item={{id: 'b', kind: 'rolling', fulcrum: 'f'}} change={change} />)
    const input = screen.getByRole('combobox', {name: 'Название подшипника'})
    await user.click(input)
    const list = screen.getByRole('listbox')
    const options = () => screen.getAllByRole('option')
    expect(options()).toHaveLength(50)
    Object.defineProperties(list, {scrollHeight: {value: 2500}, clientHeight: {value: 300}})
    fireEvent.scroll(list, {target: {scrollTop: 100}})
    expect(options()).toHaveLength(50)
    fireEvent.scroll(list, {target: {scrollTop: 2199}})
    expect(options()).toHaveLength(100)
    await user.keyboard('{Escape}')
    await user.type(input, 'Модель')
    expect(options()).toHaveLength(50)
    await user.type(input, ' 127')
    expect(options()).toHaveLength(1)
    await user.click(options()[0]!)
    expect(change).toHaveBeenCalledWith(
        '__catalog__',
        expect.objectContaining({catalogItemId: 127, fulcrum: 'f'}),
    )
})
