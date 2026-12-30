import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {createEvent, fireEvent, render, screen, waitFor} from '@testing-library/react'
import {MemoryRouter} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'
import {paths} from '@/shared/config/routes'

import {placementFixture} from '../api/Tests/__fixtures__/equipment'
import {etalonFixture} from '../api/Tests/__fixtures__/etalon'
import {EquipmentSidebar} from './EquipmentSidebar'
import {EquipmentTreeProvider} from './EquipmentTreeProvider'

afterEach(() => vi.restoreAllMocks())

function setup(
    kind: 'category' | 'placement' | 'etalon',
    failure?: 'conflict' | 'read' | 'reply' | 'lost',
    protectedDraft = false,
) {
    const client = new QueryClient()
    const warning = vi.spyOn(toast, 'warning')
    const success = vi.spyOn(toast, 'success')
    const folders = [2, 10, 3].map((id) => ({
        ...placementFixture,
        id,
        catalog_id: 7,
        name: 'Папка ' + id,
        parent_id: kind === 'placement' ? null : 1,
        order_index: id === 10 ? null : 0,
    }))
    const items = [20, 11].map((etalonId) => ({
        ...etalonFixture(),
        etalonId,
        orderIndex: null as number | null,
        parentCategoryId: 10 as number | null,
    }))
    let reads = 0
    const writes: unknown[] = []
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.catalog) return parse([{id: 7, type: 'unit_template'}])
        if (args.iface === apiIfaces.catalogCategory || args.iface === apiIfaces.unitPlacement) {
            reads++
            return parse(folders)
        }
        if (args.method === apiMethods.listEtalons)
            return parse({contractVersion: 1, databaseWritePerformed: false, items})
        if (args.method === apiMethods.getList) return parse([])
        if (args.method !== apiMethods.moveTreeItem) throw Error('Неожиданный запрос')
        writes.push(args.data)
        if (failure === 'conflict') throw Error('TREE_ITEM_MOVE_STALE')
        const etalon = kind === 'etalon'
        const target = (args.data as {targetParentId: number | null}).targetParentId
        const destinationOrder = etalon ? (target === 10 ? [11, 20] : [20]) : [2, 10, 3]
        if (failure !== 'read') {
            if (etalon) {
                items[0]!.parentCategoryId = target
                items[0]!.orderIndex = target === 10 ? 1 : 0
                items[1]!.orderIndex = 0
            } else {
                for (const folder of folders)
                    folder.order_index = destinationOrder.indexOf(folder.id)
            }
        }
        if (failure === 'lost') throw Error('TIMEOUT')
        return parse({
            databaseWritePerformed: true,
            kind,
            id: etalon ? 20 : 2,
            sourceParentId: etalon ? 10 : null,
            targetParentId: target,
            sourceOrder: etalon && target !== 10 ? [11] : destinationOrder,
            destinationOrder: failure === 'reply' ? [] : destinationOrder,
        })
    })
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter
                initialEntries={[
                    paths.database +
                        (kind === 'placement'
                            ? ''
                            : '?tree=standards&referenceNode=unit:standard:20'),
                ]}
            >
                <EquipmentTreeProvider>
                    <EquipmentSidebar protectedDraft={protectedDraft} />
                </EquipmentTreeProvider>
            </MemoryRouter>
        </QueryClientProvider>,
    )
    return {client, warning, success, writes, reads: () => reads}
}

async function drag(name: string, target: string | null, before = false) {
    const source = await screen.findByRole('button', {name})
    const dest = target ? screen.getByRole('button', {name: target}) : screen.getByRole('tabpanel')
    const dataTransfer = {effectAllowed: '', dropEffect: '', setData() {}}
    fireEvent.dragStart(source, {dataTransfer})
    for (const action of [createEvent.dragOver, createEvent.drop]) {
        const event = action(dest, {dataTransfer})
        Object.defineProperty(event, 'clientY', {value: before ? -1 : 1})
        fireEvent(dest, event)
    }
    fireEvent.dragEnd(source, {dataTransfer})
}

test.each(['category', 'placement'] as const)(
    'переставляет папку %s по видимому порядку при равных и пустых индексах',
    async (kind) => {
        const {writes, success, reads} = setup(kind)
        await drag('Папка 2', 'Папка 10', true)
        await waitFor(() => expect(success).toHaveBeenCalledOnce())
        const before = [
            {id: 10, orderIndex: null},
            {id: 2, orderIndex: 0},
            {id: 3, orderIndex: 0},
        ]
        expect(writes).toEqual([
            {
                kind,
                id: 2,
                sourceParentId: null,
                targetParentId: null,
                afterId: null,
                sourceBefore: before,
                destinationBefore: before,
            },
        ])
        expect(reads()).toBe(2)
        expect(screen.getAllByRole('button', {name: /^Папка/}).map((x) => x.textContent)).toEqual([
            'Папка 2',
            'Папка 10',
            'Папка 3',
        ])
    },
)

test.each([
    ['Папка 3', 3, null],
    [null, null, null],
    ['11 - Насос', 10, 11],
] as const)(
    'переносит эталон на %s с полным порядком и повторным чтением',
    async (target, targetParentId, afterId) => {
        const {writes, success, client} = setup('etalon')
        await drag('20 - Насос', target)
        await waitFor(() => expect(success).toHaveBeenCalledOnce())
        const sourceBefore = [
            {id: 20, orderIndex: null},
            {id: 11, orderIndex: null},
        ]
        expect(writes).toEqual([
            {
                kind: 'etalon',
                id: 20,
                sourceParentId: 10,
                targetParentId,
                afterId,
                sourceBefore,
                destinationBefore: targetParentId === 10 ? sourceBefore : [],
            },
        ])
        expect(client.getQueryData(queryKeys.equipment.standards)).toMatchObject({
            records: expect.arrayContaining([
                expect.objectContaining({
                    id: 'unit:standard:20',
                    parentId:
                        targetParentId === null ? null : 'placement:standard:' + targetParentId,
                }),
            ]),
        })
        expect(screen.getByRole('button', {name: '20 - Насос'})).toHaveAttribute(
            'aria-current',
            'true',
        )
    },
)

test.each(['conflict', 'reply', 'read'] as const)(
    'обновляет дерево без повтора записи при %s',
    async (failure) => {
        const {writes, reads, success, warning} = setup('etalon', failure)
        await drag('20 - Насос', 'Папка 3')
        await waitFor(() => expect(warning).toHaveBeenCalledOnce())
        expect(writes).toHaveLength(1)
        expect(reads()).toBe(2)
        expect(success).not.toHaveBeenCalled()
    },
)

test('после потери ответа сверяет фактическое размещение без повтора записи', async () => {
    const {writes, reads, success} = setup('etalon', 'lost')
    await drag('20 - Насос', 'Папка 3')
    await waitFor(() => expect(success).toHaveBeenCalledOnce())
    expect(writes).toHaveLength(1)
    expect(reads()).toBe(2)
})

test('не меняет дерево при несохранённом черновике', async () => {
    const {writes} = setup('etalon', undefined, true)
    await drag('20 - Насос', 'Папка 3')
    expect(writes).toHaveLength(0)
    expect(screen.getByRole('button', {name: '20 - Насос'})).not.toHaveAttribute('draggable')
})
