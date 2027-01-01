import {render, screen} from '@testing-library/react'
import type {ReactNode} from 'react'
import {MemoryRouter} from 'react-router'
import {expect, test, vi} from 'vitest'

import {WorkspaceLayout} from '@/app/WorkspaceLayout'

vi.mock('@/features/equipment-tree', () => ({
    StandardUpdateContext: {Provider: ({children}: {children: ReactNode}) => <>{children}</>},
    EquipmentTreeProvider: ({children}: {children: ReactNode}) => <>{children}</>,
    EquipmentSidebar: ({toolbar}: {toolbar: ReactNode}) => <aside>{toolbar}</aside>,
    getEquipmentTreeSearch: () => '',
}))
vi.mock('@/pages/database', () => ({
    AggregateToolbar: () => <div>Панель агрегатов</div>,
    AggregateEditorActivityProvider: ({children}: {children: ReactNode}) => <>{children}</>,
    useAggregateEditorActivity: () => ({protected: false}),
    AggregateClipboardProvider: ({children}: {children: ReactNode}) => <>{children}</>,
}))

test.each([
    ['/database', true],
    ['/routes', false],
    ['/data-import', false],
])('панель агрегатов на странице %s: %s', (path, visible) => {
    render(
        <MemoryRouter initialEntries={[path]}>
            <WorkspaceLayout />
        </MemoryRouter>,
    )
    expect(!!screen.queryByText('Панель агрегатов')).toBe(visible)
})
