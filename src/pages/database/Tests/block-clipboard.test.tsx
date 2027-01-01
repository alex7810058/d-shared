import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider, useSearchParams} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {EquipmentBranch} from '@/features/equipment-tree/ui/EquipmentBranch'
import {apiIfaces, apiMethods, queryClient, queryKeys} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {AggregateContextActions} from '../ui/actions/AggregateContextActions'
import {AggregateClipboardProvider} from '../ui/AggregateClipboardProvider'
import {DatabasePage} from '../ui/DatabasePage'
import {editorTransport} from './fixtures/etalon-editor'
import {mockShaftApi} from './fixtures/middle-shaft'
import {workingUnitWithWheel as unit} from './fixtures/working-properties'

let router: ReturnType<typeof createMemoryRouter>
afterEach(() => {
    router?.dispose()
    vi.restoreAllMocks()
    queryClient.clear()
})

function WorkingDatabase() {
    const [params, setParams] = useSearchParams()
    return (
        <AggregateClipboardProvider>
            <EquipmentBranch
                nodes={[12, 13].map((id) => ({
                    id: 'unit:' + id,
                    sourceId: String(id),
                    name: 'Установка ' + id,
                    kind: 'unit' as const,
                    parentId: 'placement:1',
                    order: id,
                    children: [],
                }))}
                selectedId={params.get('node')}
                expanded={new Set()}
                searching={false}
                onSelect={(node) => setParams({node})}
                onToggle={() => {}}
                renderUnitActions={(id, parentId) => (
                    <AggregateContextActions id={id} parentId={parentId} />
                )}
            />
            <DatabasePage />
        </AggregateClipboardProvider>
    )
}

function openEditor(url = '/?node=unit:12') {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    router = createMemoryRouter([{path: '/', element: <WorkingDatabase />}], {
        initialEntries: [url],
    })
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    return userEvent.setup()
}

test.each([12, 13])(
    'копирует блок из агрегата %i в агрегат 12 через дерево и обновляет список',
    async (sourceId) => {
        const {request} = mockShaftApi(false, unit)
        const transport = request.getMockImplementation()!
        request.mockImplementation(async (args, parse) => {
            if (
                args.iface === apiIfaces.unit &&
                args.method === apiMethods.getList &&
                args.where === 'id = 13'
            )
                return parse([
                    {...unit, id: 13, name: 'Источник', blockCopySnapshot: 'a'.repeat(64)},
                ])
            return transport(args, parse)
        })
        const user = openEditor('/?node=unit:' + sourceId)
        const read = async () => aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12)
        queryClient.setQueryData(queryKeys.equipment.units, [unit])
        const pump = await screen.findByRole('button', {name: 'Насос'})
        expect(pump).toHaveAttribute('aria-pressed', 'false')
        fireEvent.contextMenu(pump)
        await user.click(await screen.findByRole('menuitem', {name: 'Копировать блок'}))
        expect(pump).toHaveAttribute('aria-pressed', 'false')
        const target = screen.getByRole('button', {name: 'Установка 12'})
        await user.click(target)
        expect(await screen.findByRole('heading', {name: /Установка$/})).toBeVisible()
        fireEvent.contextMenu(target)
        await user.click(await screen.findByRole('menuitem', {name: 'Вставить'}))
        await waitFor(() => expect(screen.getAllByRole('button', {name: 'Насос'})).toHaveLength(2))
        await waitFor(() =>
            expect(
                queryClient.getQueryData<(typeof unit)[]>(queryKeys.equipment.units)?.[0]?.blocks,
            ).toHaveLength(3),
        )
        const saved = await read()
        const copy = saved.blocks[2]!
        expect(
            request.mock.calls.find(([args]) => args.method === apiMethods.update)?.[0].data,
        ).toMatchObject({
            blockCopy: {sourceUnitId: sourceId, sourceBlockId: 'b', targetBlockId: copy.id},
        })
        expect(copy).toMatchObject({name: 'Насос', first_shaft: '3', first_fulcrum: '3'})
        expect(copy.id).not.toBe('b')
        expect(saved.shafts[2]).toMatchObject({block: copy.id, number: '3'})
        expect(saved.fulcrums[2]).toMatchObject({
            block: copy.id,
            shaft: saved.shafts[2]!.id,
            number: 3,
        })
        expect(saved.supplements).toEqual([
            unit.supplements[0],
            expect.objectContaining({shaft: saved.shafts[2]!.id}),
        ])
        expect(request.mock.calls.some(([args]) => args.method === apiMethods.copyAggregate)).toBe(
            false,
        )
    },
)

test('нельзя скопировать блок, пока в редакторе есть несохранённые изменения', async () => {
    mockShaftApi(false, unit)
    openEditor()
    fireEvent.change(await screen.findByLabelText('Название блока'), {target: {value: 'Новое имя'}})
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Насос'}))
    expect(await screen.findByRole('menuitem', {name: 'Копировать блок'})).toHaveAttribute(
        'data-disabled',
    )
})

test('на названии блока эталона команда копирования рабочего блока не появляется', async () => {
    editorTransport()
    openEditor('/?tree=standards&referenceNode=unit:standard:20')
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'Блок'}))
    expect(screen.queryByRole('menuitem', {name: 'Копировать блок'})).toBeNull()
})
