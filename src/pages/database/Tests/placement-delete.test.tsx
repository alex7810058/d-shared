import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {apiIfaces, apiMethods, diezApi, queryClient} from '@/shared/api'

import {AggregateToolbar} from '../ui/actions/AggregateToolbar'

vi.mock('@/features/equipment-tree', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/equipment-tree')>()),
    useEquipmentSelection: () => ({
        tab: 'aggregates',
        selected: {id: 'placement:14', kind: 'placement', sourceId: '14', name: 'Цех'},
    }),
}))

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

test('удаление уровня скрывает только выбранную группу после подтверждения', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (args, parse) => parse(args.data))
    const user = userEvent.setup()
    render(
        <AppProviders>
            <MemoryRouter>
                <AggregateToolbar />
            </MemoryRouter>
        </AppProviders>,
    )
    await user.click(screen.getByRole('button', {name: 'Удалить группу'}))
    expect(screen.getByText(/Группа «Цех» вместе с подгруппами и агрегатами/)).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(request).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', {name: 'Удалить группу'}))
    await user.click(screen.getByRole('button', {name: 'Подтвердить удаление'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0]?.[0]).toEqual({
        iface: apiIfaces.unitPlacement,
        method: apiMethods.update,
        data: {id: 14, deleted_at: expect.any(String)},
    })
})
