import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useState} from 'react'
import {expect, test} from 'vitest'

import {SegmentedControl} from '../segmented-control'
import {TabsContent} from '../tabs'

function Example() {
    const [value, setValue] = useState('first')
    return (
        <SegmentedControl
            aria-label="Режим"
            value={value}
            onValueChange={setValue}
            options={[
                {value: 'first', label: 'Первый'},
                {value: 'disabled', label: 'Недоступный', disabled: true},
                {value: 'last', label: 'Последний'},
            ]}
        >
            <TabsContent value="first">Первое содержимое</TabsContent>
            <TabsContent value="last">Последнее содержимое</TabsContent>
        </SegmentedControl>
    )
}

test('переключает произвольные варианты и связанное содержимое', async () => {
    render(<Example />)
    expect(screen.getByRole('tablist', {name: 'Режим'})).toBeVisible()
    expect(screen.getByRole('tab', {name: 'Первый'})).toHaveAttribute('aria-selected', 'true')
    await userEvent.setup().click(screen.getByRole('tab', {name: 'Последний'}))
    expect(screen.getByText('Последнее содержимое')).toBeVisible()
    expect(screen.queryByText('Первое содержимое')).not.toBeInTheDocument()
})

test('доступен с клавиатуры и пропускает отключённый вариант', async () => {
    render(<Example />)
    const user = userEvent.setup()
    await user.tab()
    expect(screen.getByRole('tab', {name: 'Первый'})).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', {name: 'Последний'})).toHaveFocus()
    expect(screen.getByRole('tab', {name: 'Последний'})).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', {name: 'Недоступный'})).toBeDisabled()
})
