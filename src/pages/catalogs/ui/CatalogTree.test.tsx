import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {catalogsRepository} from '@/features/catalog-tree'
import {queryClient} from '@/shared/api'

import {CatalogsPage} from './CatalogsPage'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    localStorage.clear()
})

test('фирмы и группы выделены полужирным, модели и дефекты сохраняют обычное начертание', async () => {
    const user = userEvent.setup()
    const catalog = {name: null, description: null, is_editable_by_user: false}
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {...catalog, id: 1, type: 'bearing', cid: null},
        {...catalog, id: 2, type: 'diag_state', cid: 'TEST_DS_MAIN'},
    ])
    const row = {path: null, ciid: null, order_index: 0, deleted_at: null}
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {...row, id: 10, catalog_id: 1, parent_id: null, name: 'Фирма А'},
        {...row, id: 20, catalog_id: 2, parent_id: null, name: 'Опора'},
    ])
    vi.spyOn(catalogsRepository, 'getItemBases').mockResolvedValue([
        {...row, id: 11, catalog_id: 1, parent_id: 10, name: '6205', details: {kind: 'rolling'}},
    ])
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
        {
            ...row,
            id: 21,
            catalog_id: 2,
            parent_id: 20,
            name: 'Износ',
            catalog_category_id: null,
            details: null,
        },
    ])
    render(
        <AppProviders>
            <MemoryRouter initialEntries={['/catalogs']}>
                <CatalogsPage />
            </MemoryRouter>
        </AppProviders>,
    )
    expect
        .soft(await screen.findByRole('button', {name: 'Фирма А'}))
        .toHaveClass('font-semibold', 'text-black')
    await user.click(await screen.findByRole('button', {name: 'Развернуть'}))
    expect.soft(screen.getByRole('button', {name: '6205'})).toHaveClass('font-normal', 'text-black')
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    const group = await screen.findByRole('button', {name: 'Опора'})
    expect.soft(group).toHaveClass('in-catalogs:font-semibold')
    await user.click(group)
    expect(screen.getByRole('button', {name: 'Износ'})).toHaveClass('font-normal')
})
