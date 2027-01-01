import {act, fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter, useLocation} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {EquipmentBranch} from '@/features/equipment-tree/ui/EquipmentBranch'
import {StandardContextActions} from '@/features/equipment-tree/ui/StandardContextActions'
import {apiMethods, ApiResponseError, queryClient} from '@/shared/api'

import {AggregateContextActions} from '../ui/actions/AggregateContextActions'
import {AggregateClipboardProvider} from '../ui/AggregateClipboardProvider'
import {standardTransport, standardFixture, summary} from './fixtures/standard-transport'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})
function Address() {
    return <output aria-label="Адрес">{useLocation().search}</output>
}
function setup(failure?: 'route' | 'timeout' | 'lost' | 'stale') {
    const {request} = standardTransport()
    const transport = request.getMockImplementation()!
    let id = 9
    const version = {sourceId: 13, snapshotSha256: 'c'.repeat(64), graphSha256: null}
    const saved = new Map<number, object>()
    request.mockImplementation(async (args, parse) => {
        const data = args.data as {
            parentCategoryId: number | null
            etalonId: number
            sourceUnitId?: number
        }
        if (args.method === apiMethods.getAggregateCopySource)
            return parse({
                ...version,
                name: 'Насос',
                pictures: standardFixture.images,
                configuration: {...standardFixture.configuration, possible_defects: []},
            })
        if (
            args.method === apiMethods.createEtalonFromUnit ||
            args.method === apiMethods.copyEtalon
        ) {
            if (failure === 'route')
                throw new ApiResponseError('ETALON_ROUTE_COPY_READBACK_MISMATCH')
            if (failure === 'stale') throw new ApiResponseError('ETALON_REVISION_CONFLICT')
            const created = {
                ...summary,
                contractVersion: 1,
                etalonId: ++id,
                revision: 1,
                parentCategoryId: data.parentCategoryId,
                sourceUnitId: data.sourceUnitId ?? null,
                name: 'Образец_' + id,
                snapshot: standardFixture,
            }
            saved.set(id, created)
            if (failure === 'timeout') throw Error('TIMEOUT')
            return parse({...created, databaseWritePerformed: true})
        }
        if (args.method === apiMethods.getEtalon && saved.has(data.etalonId))
            return parse({
                ...saved.get(data.etalonId),
                databaseWritePerformed: false,
                ...(failure === 'lost' ? {revision: 2} : {}),
            })
        if (args.method === apiMethods.validateEtalonConfiguration)
            return parse({
                contractVersion: 1,
                etalonId: data.etalonId,
                revision: 1,
                issues: [
                    {code: 'MASTER_SHAFT_MISSING', path: 'shafts', detail: 'Не задан задающий вал'},
                ],
            })
        if (args.method === apiMethods.createUnitFromEtalon)
            return transport(
                {...args, data: {...data, name: 'Типовой двигатель_1', unitid: 'std1_1'}},
                parse,
            )
        if (args.method === apiMethods.validateConfiguration)
            return parse({contractVersion: 2, issues: []})
        return transport(args, parse)
    })
    const props = {
        selectedId: null,
        expanded: new Set<string>(),
        searching: false,
        onSelect: vi.fn<() => void>(),
        onToggle: vi.fn<() => void>(),
    }
    const node = {order: 0, children: [], parentId: null}
    render(
        <AppProviders>
            <MemoryRouter>
                <AggregateClipboardProvider>
                    <Address />
                    <EquipmentBranch
                        {...props}
                        nodes={[
                            {
                                ...node,
                                kind: 'unit',
                                id: 'unit:13',
                                sourceId: '13',
                                name: 'Насос',
                                parentId: 'placement:7',
                            },
                        ]}
                        renderUnitActions={(key, parentId) => (
                            <AggregateContextActions id={key} parentId={parentId} />
                        )}
                    />
                    <EquipmentBranch
                        {...props}
                        nodes={[
                            {
                                ...node,
                                kind: 'unit',
                                id: 'unit:standard:5',
                                sourceId: '5',
                                revision: 7,
                                name: 'Образец',
                            },
                            {
                                ...node,
                                kind: 'placement',
                                id: 'placement:standard:3',
                                sourceId: '3',
                                name: 'Папка',
                            },
                        ]}
                        renderStandardActions={(item) => (
                            <StandardContextActions
                                nodeId={item.id}
                                kind={item.kind}
                                name={item.name}
                                revision={item.revision}
                                refresh={vi.fn<() => void>()}
                            />
                        )}
                    />
                </AggregateClipboardProvider>
            </MemoryRouter>
        </AppProviders>,
    )
    const user = userEvent.setup()
    async function command(name: string, action: string) {
        fireEvent.contextMenu(screen.getByRole('button', {name}))
        await user.click(await screen.findByRole('menuitem', {name: action}))
    }
    return {request, command, version, saved}
}
test('копирует машину в папку эталонов и повторно вставляет после корневого эталона', async () => {
    const {command, request, version} = setup()
    await command('Насос', 'Копировать')
    await command('Папка', 'Вставить')
    await waitFor(() => expect(screen.getByLabelText('Адрес')).toHaveTextContent('standard%3A10'))
    await screen.findAllByText(/задающий вал/i)
    await command('Образец', 'Вставить')
    await waitFor(() => expect(screen.getByLabelText('Адрес')).toHaveTextContent('standard%3A11'))
    const {sourceId: sourceUnitId, ...checks} = version
    expect(
        request.mock.calls
            .filter(([a]) => a.method === apiMethods.createEtalonFromUnit)
            .map(([a]) => a.data),
    ).toEqual([
        {sourceUnitId, ...checks, autoIdentity: true, afterEtalonId: null, parentCategoryId: 3},
        {sourceUnitId, ...checks, autoIdentity: true, afterEtalonId: 5, parentCategoryId: null},
    ])
})
test('клавиши дерева копируют одну ревизию эталона в обе базы', async () => {
    const {request} = setup()
    function press(name: string, code: string) {
        fireEvent.keyDown(screen.getByRole('button', {name}), {ctrlKey: true, code})
    }
    await act(async () => press('Образец', 'KeyC'))
    press('Папка', 'KeyV')
    await waitFor(() => expect(screen.getByLabelText('Адрес')).toHaveTextContent('standard%3A10'))
    await screen.findAllByText(/задающий вал/i)
    press('Насос', 'KeyV')
    await waitFor(() => expect(screen.getByLabelText('Адрес')).toHaveTextContent('unit%3A42'))
    const data = {etalonId: 5, expectedRevision: 7, autoIdentity: true}
    expect(request.mock.calls.find(([a]) => a.method === apiMethods.copyEtalon)?.[0].data).toEqual({
        ...data,
        parentCategoryId: 3,
        afterEtalonId: null,
    })
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.createUnitFromEtalon)?.[0].data,
    ).toEqual({...data, placementId: 7, afterUnitId: 13})
})
test.each(['timeout', 'lost', 'route', 'stale'] as const)(
    'отказ при вставке эталона — %s',
    async (failure) => {
        const {command, saved} = setup(failure)
        await command('Образец', 'Копировать')
        await command('Папка', 'Вставить')
        await screen.findByText(
            failure === 'route'
                ? /функции маршрутов/
                : failure === 'stale'
                  ? /Эталон изменился/
                  : /перед повтором/,
        )
        expect(screen.getByLabelText('Адрес')).toBeEmptyDOMElement()
        fireEvent.contextMenu(screen.getByRole('button', {name: 'Папка'}))
        expect(
            (await screen.findByRole('menuitem', {name: 'Вставить'})).hasAttribute('data-disabled'),
        ).toBe(failure !== 'route')
        expect(saved.size).toBe(failure === 'route' || failure === 'stale' ? 0 : 1)
    },
)
