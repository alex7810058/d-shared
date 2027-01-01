import {useQuery} from '@tanstack/react-query'
import {render, screen, waitFor} from '@testing-library/react'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {unitFixture} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {diezApi, getUnitList, queryClient, queryKeys} from '@/shared/api'
import {databaseAggregateUrl} from '@/shared/config/routes'

import {AggregateToolbar} from '../ui/actions/AggregateToolbar'
import {DatabasePage} from '../ui/DatabasePage'

vi.mock('@/features/equipment-tree', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/equipment-tree')>()),
    useEquipmentSelection: () => ({
        tab: 'aggregates',
        selected: {kind: 'unit', sourceId: '5', parentId: 'placement:14'},
    }),
}))
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})
function TreeQuery() {
    const query = useQuery({queryKey: queryKeys.equipment.units, queryFn: getUnitList})
    return <span>{query.isSuccess ? 'Дерево загружено' : 'Загрузка'}</span>
}
test('открытие редактора загружает только выбранный агрегат, не перезапрашивая дерево', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === 'unit' && args.method === 'getList') return parse([unitFixture])
        throw Error('Неожиданный запрос')
    })
    const router = createMemoryRouter([
        {
            path: '*',
            element: (
                <>
                    <TreeQuery />
                    <AggregateToolbar />
                    <DatabasePage />
                </>
            ),
        },
    ])
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    await screen.findByText('Дерево загружено')
    await router.navigate(databaseAggregateUrl('5', ''))
    await screen.findByLabelText('Редактор агрегата')
    await waitFor(() => expect(screen.getByRole('tab', {name: 'Опоры'})).toBeInTheDocument())
    const calls = request.mock.calls.map(([args]) => args).filter((args) => args.iface === 'unit')
    expect(calls).toHaveLength(2)
    expect(calls.filter((args) => args.where === undefined)).toHaveLength(1)
    expect(calls.filter((args) => args.where === 'id = 5')).toHaveLength(1)
    router.dispose()
})
