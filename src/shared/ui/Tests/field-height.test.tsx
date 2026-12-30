import {render, screen} from '@testing-library/react'
import {expect, test} from 'vitest'

import {Command, CommandInput} from '../command'
import {Input} from '../input'
import {Select, SelectTrigger, SelectValue} from '../select'

test('поле, селект и поиск в списке используют общую высоту', () => {
    render(
        <>
            <Input aria-label="Поле" />
            <Select>
                <SelectTrigger aria-label="Селект">
                    <SelectValue placeholder="Выберите" />
                </SelectTrigger>
            </Select>
            <Command>
                <CommandInput aria-label="Поиск" />
            </Command>
        </>,
    )
    for (const name of ['Поле', 'Селект', 'Поиск']) {
        expect(screen.getByLabelText(name)).toHaveClass('h-(--field-height)')
    }
})
