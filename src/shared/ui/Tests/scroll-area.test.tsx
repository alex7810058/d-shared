import {fireEvent, render, screen} from '@testing-library/react'
import {createRef} from 'react'
import {expect, test, vi} from 'vitest'

import {ScrollArea, ScrollPanel} from '../scroll-area'

test('панель оставляет отступы внутри области прокрутки и сохраняет интервалы формы', () => {
    render(
        <ScrollPanel contentClassName="space-y-4">
            <p>Последняя строка</p>
        </ScrollPanel>,
    )
    const row = screen.getByText('Последняя строка')
    expect(row.closest('[data-slot="scroll-area-viewport"]')).toHaveStyle({
        overflowX: 'hidden',
        overflowY: 'scroll',
    })
    expect(row.parentElement).toHaveClass('pr-3', 'pb-5', 'space-y-4')
})

test('предоставляет viewport для прокрутки и сохраняет роль области', () => {
    const viewport = createRef<HTMLDivElement>()
    render(
        <ScrollArea aria-label="Содержимое" role="tabpanel" viewportRef={viewport}>
            <p>Данные</p>
        </ScrollArea>,
    )
    expect(screen.getByRole('tabpanel', {name: 'Содержимое'})).toContainElement(viewport.current)
    expect(viewport.current).toContainElement(screen.getByText('Данные'))
    expect(viewport.current).toHaveStyle({overflowX: 'scroll', overflowY: 'scroll'})
})
test('ограничивает оси горизонтального списка и передаёт события viewport', () => {
    const viewport = createRef<HTMLDivElement>(),
        wheel = vi.fn<() => void>()
    render(
        <ScrollArea
            orientation="horizontal"
            viewportRef={viewport}
            viewportProps={{onWheel: wheel}}
            contentClassName="grid"
        >
            <p>Дата</p>
        </ScrollArea>,
    )
    expect(viewport.current).toHaveStyle({overflowX: 'scroll', overflowY: 'hidden'})
    fireEvent.wheel(viewport.current!, {deltaY: 20})
    expect(wheel).toHaveBeenCalledOnce()
})
