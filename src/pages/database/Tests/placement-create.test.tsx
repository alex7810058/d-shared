import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {diezApi, queryClient} from '@/shared/api'

import {PlacementCreate} from '../ui/actions/PlacementCreate'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})
test('создаёт подгруппу под выбранным родителем и перечитывает результат', async () => {
    const parent = {
        id: 3,
        name: 'Группа',
        parent_id: null,
        level: 1,
        order_index: 1,
        deleted_at: null,
    }
    const created = {
        id: 4,
        name: 'Подгруппа',
        parent_id: 3,
        level: 2,
        order_index: 1,
        deleted_at: null,
    }
    let reads = 0
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'create') return parse({id: 4})
        reads++
        return parse(reads === 1 ? [parent] : [parent, created])
    })
    const close = vi.fn<() => void>()
    const onCreated = vi.fn<(id: string) => void>()
    const user = userEvent.setup()
    render(
        <AppProviders>
            <PlacementCreate parent={3} close={close} onCreated={onCreated} />
        </AppProviders>,
    )
    await user.type(screen.getByLabelText('Название группы'), 'Подгруппа')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(close).toHaveBeenCalled())
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            method: 'create',
            data: {name: 'Подгруппа', parent_id: 3, level: 2, order_index: 1},
        }),
        expect.any(Function),
    )
    expect(reads).toBe(2)
    expect(onCreated).toHaveBeenCalledWith('placement:4')
})
