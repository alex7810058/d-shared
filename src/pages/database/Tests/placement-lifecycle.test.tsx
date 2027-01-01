import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {EquipmentSidebar, EquipmentTreeProvider} from '@/features/equipment-tree'
import {
    placementFixture,
    unitFixture,
} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {apiIfaces, apiMethods, diezApi, queryClient} from '@/shared/api'

import {AggregateToolbar} from '../ui/actions/AggregateToolbar'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

function openTree(search: string) {
    return render(
        <AppProviders>
            <MemoryRouter initialEntries={['/database?' + search]}>
                <EquipmentTreeProvider>
                    <EquipmentSidebar toolbar={<AggregateToolbar />} />
                </EquipmentTreeProvider>
            </MemoryRouter>
        </AppProviders>,
    )
}

test('новая подгруппа выделяется при активном поиске, удалённая ветка скрыта и после открытия базы заново', async () => {
    const user = userEvent.setup()
    const parent = {...placementFixture, order_index: null}
    const child = {...placementFixture, id: 15, name: 'Линия', level: 3, parent_id: 14}
    const sibling = {...placementFixture, id: 17, name: 'Отдел'}
    let created = false
    let removed = false
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.unitPlacement) {
            if (args.method === apiMethods.create) {
                created = true
                return parse(child)
            }
            if (args.method === apiMethods.update) {
                removed = true
                return parse(args.data)
            }
            return parse([
                {...parent, deleted_at: removed ? '2026-12-25' : null},
                sibling,
                ...(created ? [child] : []),
            ])
        }
        return parse(created ? [{...unitFixture, placement_id: 15}] : [])
    })
    const view = openTree('node=placement:14&q=Цех')
    await screen.findByRole('button', {name: 'Цех', current: true})
    await user.click(screen.getByRole('button', {name: 'Создать подгруппу'}))
    await user.type(screen.getByLabelText('Название группы'), 'Линия')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('button', {name: 'Линия', current: true})).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Цех'}))
    await user.click(screen.getByRole('button', {name: 'Удалить группу'}))
    await user.click(screen.getByRole('button', {name: 'Подтвердить удаление'}))
    await waitFor(() => expect(screen.queryByRole('button', {name: 'Цех'})).toBeNull())
    view.unmount()
    queryClient.clear()
    openTree('node=unit:5')
    expect(await screen.findByRole('button', {name: 'Отдел'})).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Линия'})).toBeNull()
    expect(screen.queryByRole('button', {name: /ag11/})).toBeNull()
})
