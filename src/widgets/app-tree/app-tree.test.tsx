import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {Button} from '@/shared/ui/button'

import {AppTree} from './app-tree'
import type {AppTreeItem} from './types'

test('закрытая ветка монтирует записи только после раскрытия и порциями', async () => {
    const children: AppTreeItem[] = Array.from({length: 161}, (_, index) => ({
        id: `item-${index + 1}`,
        href: `item-${index + 1}`,
        label: `Запись ${index + 1}`,
        kind: 'item',
    }))
    render(
        <AppTree
            items={[{id: 'folder', href: 'folder', label: 'Папка', kind: 'folder', children}]}
            itemContent={(item) => <Button>{item.label}</Button>}
        />,
    )

    const user = userEvent.setup()
    expect(screen.queryByText('Запись 1')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Развернуть'}))
    expect(screen.getByText('Запись 80')).toBeInTheDocument()
    expect(screen.queryByText('Запись 81')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Показать ещё'}))
    expect(screen.getByText('Запись 160')).toBeInTheDocument()
    expect(screen.queryByText('Запись 161')).not.toBeInTheDocument()
    screen.getByRole('button', {name: 'Показать ещё'}).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByText('Запись 161')).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Запись 161'})).toHaveFocus()
    expect(screen.queryByRole('button', {name: 'Показать ещё'})).not.toBeInTheDocument()
})
