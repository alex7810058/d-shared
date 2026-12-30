import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter, useLocation} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {paths} from '@/shared/config/routes'

import {etalonFixture} from '../api/Tests/__fixtures__/etalon'
import {useEquipmentTree} from '../hooks/useEquipmentTree'
import {EquipmentPanel} from './EquipmentPanel'
import {StandardToolbar} from './StandardToolbar'

afterEach(() => vi.restoreAllMocks())

function Panel() {
    const tree = useEquipmentTree()
    const {search} = useLocation()
    return (
        <>
            <EquipmentPanel
                tree={tree}
                toolbar={<StandardToolbar onCreate={tree.select} selected={tree.selected} />}
            />
            <output aria-label="Выбор">{search}</output>
        </>
    )
}

test('созданный в пустом дереве эталон доступен при новом чтении, выбор агрегата с тем же номером не теряется', async () => {
    const card = {...etalonFixture({name: 'Насос'}), parentCategoryId: null}
    let created = false
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.catalog) return parse([])
        if (args.method === apiMethods.listEtalons)
            return parse({
                contractVersion: 1,
                databaseWritePerformed: false,
                items: created ? [card] : [],
            })
        if (args.method === apiMethods.createEmptyEtalon) {
            created = true
            return parse({...card, databaseWritePerformed: true})
        }
        if (args.method === apiMethods.getEtalon) return parse(card)
        throw Error('Неожиданный запрос')
    })
    function mount() {
        return render(
            <QueryClientProvider client={new QueryClient()}>
                <MemoryRouter
                    initialEntries={[
                        {pathname: paths.database, search: '?tree=standards&node=unit:20'},
                    ]}
                >
                    <Panel />
                </MemoryRouter>
            </QueryClientProvider>,
        )
    }
    const user = userEvent.setup()
    const first = mount()
    expect(await screen.findByText('Эталоны отсутствуют.')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Создать эталон'}))
    await user.type(screen.getByLabelText('Название'), 'Насос')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('button', {name: '20 - Насос'})).toBeVisible()
    await vi.waitFor(() =>
        expect(screen.getByLabelText('Выбор')).toHaveTextContent(
            'referenceNode=unit%3Astandard%3A20',
        ),
    )
    first.unmount()
    mount()
    const node = await screen.findByRole('button', {name: '20 - Насос'})
    await user.click(node)
    const selection = new URLSearchParams(screen.getByLabelText('Выбор').textContent ?? '')
    expect(selection.get('referenceNode')).toBe('unit:standard:20')
    expect(selection.get('node')).toBe('unit:20')
    fireEvent.contextMenu(node)
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    expect(await screen.findByLabelText('Название')).toHaveValue('Насос')
    expect(
        request.mock.calls.filter(([r]) => r.iface === apiIfaces.unit).map(([r]) => r.method),
    ).toEqual([
        apiMethods.listEtalons,
        apiMethods.createEmptyEtalon,
        apiMethods.getEtalon,
        apiMethods.listEtalons,
        apiMethods.listEtalons,
        apiMethods.getEtalon,
    ])
    expect(request.mock.calls.some(([r]) => r.iface === apiIfaces.catalogItem)).toBe(false)
})
