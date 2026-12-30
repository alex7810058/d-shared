import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {SectionTabsList, SectionTabsTrigger, Tabs, TabsContent} from '../tabs'

test('общие вкладки переключают содержимое с клавиатуры', async () => {
    render(
        <Tabs defaultValue="one">
            <SectionTabsList aria-label="Разделы">
                <SectionTabsTrigger value="one">Первая</SectionTabsTrigger>
                <SectionTabsTrigger value="two">Вторая</SectionTabsTrigger>
            </SectionTabsList>
            <TabsContent value="one">Первое содержимое</TabsContent>
            <TabsContent value="two">Второе содержимое</TabsContent>
        </Tabs>,
    )
    const user = userEvent.setup()
    await user.tab()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', {name: 'Вторая'})).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Второе содержимое')).toBeVisible()
})
