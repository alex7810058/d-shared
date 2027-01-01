import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter, useLocation} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {useSessionStore} from '@/entities/session'
import {EquipmentBranch} from '@/features/equipment-tree/ui/EquipmentBranch'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

import {AggregateContextActions} from '../ui/actions/AggregateContextActions'
import {AggregatePlacementActions} from '../ui/actions/AggregatePlacementActions'
import {AggregateClipboardProvider} from '../ui/AggregateClipboardProvider'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})
function Location() {
    return <output aria-label="Адрес">{useLocation().search}</output>
}
const version = {sourceId: 13, snapshotSha256: 'c'.repeat(64), graphSha256: 'd'.repeat(64)}
function setup(fail?: 'timeout' | 'stale' | 'collision') {
    const rows: Record<string, unknown>[] = [
        {
            id: 13,
            name: 'Насос',
            unitid: 'P13',
            placement_id: 1,
            deleted_at: null,
            blocks: [{id: 'b'}],
            shafts: [],
            fulcrums: [],
            bearings: [],
            transmissions: [],
            supplements: [],
            possible_defects: [],
        },
        {id: 15, name: 'Насос - копия', unitid: 'P15', placement_id: 2, deleted_at: null},
    ]
    const configuration = structuredClone(rows[0]!)
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.unitPicture) return parse([])
        if (args.method === apiMethods.getList) return parse(rows)
        if (args.method === apiMethods.getAggregateCopySource)
            return parse({...version, name: 'Насос', configuration})
        if (args.iface === apiIfaces.unit && args.method === apiMethods.copyAggregate) {
            if (fail === 'collision') {
                fail = undefined
                throw new ApiResponseError('AGGREGATE_COPY_NAME_DUPLICATE')
            }
            if (fail === 'stale') throw new ApiResponseError('AGGREGATE_COPY_STALE')
            const created = {
                id: 14,
                name: 'Насос',
                unitid: 'P13_1',
                placement_id: (args.data as {placement_id: number}).placement_id,
            }
            rows.push({...configuration, ...created})
            if (fail === 'timeout') throw Error('TIMEOUT')
            return parse(created)
        }
        if (args.method === apiMethods.validateConfiguration) {
            return parse({
                contractVersion: 2,
                status: 'invalid',
                validationComplete: true,
                issues: [
                    {code: 'MASTER_SHAFT_MISSING', path: 'shafts', detail: 'Не задан задающий вал'},
                ],
                warnings: [],
                unchecked: [],
            })
        }
        throw Error('Неожиданный запрос')
    })
    render(
        <AppProviders>
            <MemoryRouter>
                <AggregateClipboardProvider>
                    <Location />
                    <EquipmentBranch
                        nodes={[
                            {
                                id: 'unit:13',
                                sourceId: '13',
                                name: 'Насос',
                                kind: 'unit',
                                parentId: 'placement:1',
                                order: 0,
                                children: [],
                            },
                            {
                                id: 'placement:2',
                                sourceId: '2',
                                name: 'Цех',
                                kind: 'placement',
                                parentId: null,
                                order: 0,
                                children: [],
                            },
                        ]}
                        selectedId="unit:13"
                        expanded={new Set()}
                        searching={false}
                        onSelect={() => {}}
                        onToggle={() => {}}
                        renderUnitActions={(id, parentId) => (
                            <AggregateContextActions id={id} parentId={parentId} />
                        )}
                        renderPlacementActions={(id) => <AggregatePlacementActions id={id} />}
                    />
                </AggregateClipboardProvider>
            </MemoryRouter>
        </AppProviders>,
    )
    return {request, rows, user: userEvent.setup()}
}
async function menu(name: string) {
    fireEvent.contextMenu(screen.getByRole('button', {name}))
    await screen.findByRole('menu')
}

test('копирует без модалки и вставляет снимок в группу с автоматическими именем и идентификатором', async () => {
    const {request, rows, user} = setup()
    await menu('Цех')
    expect(screen.getByRole('menuitem', {name: 'Вставить'})).toHaveAttribute('data-disabled')
    await user.keyboard('{Escape}')
    await menu('Насос')
    await user.click(screen.getByRole('menuitem', {name: 'Копировать'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await menu('Цех')
    await waitFor(() =>
        expect(screen.getByRole('menuitem', {name: 'Вставить'})).not.toHaveAttribute(
            'data-disabled',
        ),
    )
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
        apiMethods.getAggregateCopySource,
        apiMethods.getList,
    ])
    rows[0]!.blocks = []
    await user.click(screen.getByRole('menuitem', {name: 'Вставить'}))
    await waitFor(() => expect(screen.getByLabelText('Адрес')).toHaveTextContent('unit%3A14'))
    expect(
        request.mock.calls
            .filter(([args]) => args.iface === apiIfaces.unit)
            .map(([args]) => args.method),
    ).toEqual([
        apiMethods.getAggregateCopySource,
        apiMethods.getList,
        apiMethods.copyAggregate,
        apiMethods.getList,
        apiMethods.validateConfiguration,
    ])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.unit,
            method: apiMethods.copyAggregate,
            data: expect.objectContaining({
                autoIdentity: true,
                afterUnitId: null,
                placement_id: 2,
                ...version,
            }),
        }),
        expect.any(Function),
        expect.objectContaining({isCurrent: expect.any(Function)}),
    )
    await screen.findByText(/задающий вал/i)
    await menu('Цех')
    expect(screen.getByRole('menuitem', {name: 'Вставить'})).not.toHaveAttribute('data-disabled')
})

test.each([
    ['timeout', /Не удалось подтвердить создание агрегата.*Если.*нет/],
    ['stale', /Скопируйте агрегат заново/],
] as const)('блокирует повтор из буфера после %s', async (failure, message) => {
    queryClient.setQueryData(queryKeys.equipment.units, [])
    const {request, user} = setup(failure)
    await menu('Насос')
    await user.click(screen.getByRole('menuitem', {name: 'Копировать'}))
    await menu('Цех')
    await waitFor(() =>
        expect(screen.getByRole('menuitem', {name: 'Вставить'})).not.toHaveAttribute(
            'data-disabled',
        ),
    )
    await user.click(screen.getByRole('menuitem', {name: 'Вставить'}))
    await screen.findByText(message)
    expect(screen.getByLabelText('Адрес')).toBeEmptyDOMElement()
    expect(queryClient.getQueryState(queryKeys.equipment.units)?.isInvalidated).toBe(
        failure === 'timeout',
    )
    await menu('Цех')
    expect(screen.getByRole('menuitem', {name: 'Вставить'})).toHaveAttribute('data-disabled')
    expect(
        request.mock.calls.filter(([args]) => args.method === apiMethods.copyAggregate),
    ).toHaveLength(1)
})

test('после отказа из-за занятого имени повторная вставка использует прежний снимок и серверный подбор ID', async () => {
    const {request, user, rows} = setup('collision')
    await menu('Насос')
    await user.click(screen.getByRole('menuitem', {name: 'Копировать'}))
    await menu('Цех')
    await user.click(screen.getByRole('menuitem', {name: 'Вставить'}))
    await screen.findByText(/название уже используется/)
    const copies = () =>
        request.mock.calls.filter(([args]) => args.method === apiMethods.copyAggregate)
    expect(copies()).toHaveLength(1)
    rows.push({id: 16, name: 'Насос - копия (2)', unitid: 'P16', placement_id: 2, deleted_at: null})
    await menu('Цех')
    await user.click(screen.getByRole('menuitem', {name: 'Вставить'}))
    await waitFor(() => expect(screen.getByLabelText('Адрес')).toHaveTextContent('unit%3A14'))
    expect(copies()[1]?.[0].data).toMatchObject({...version, autoIdentity: true})
    expect(
        request.mock.calls.filter(([a]) => a.method === apiMethods.getAggregateCopySource),
    ).toHaveLength(1)
})

test('вставляет за выбранной машиной её группы', async () => {
    const {request, user} = setup()
    await menu('Насос')
    await user.click(screen.getByRole('menuitem', {name: 'Копировать'}))
    await menu('Насос')
    await user.click(screen.getByRole('menuitem', {name: 'Вставить'}))
    await waitFor(() => expect(screen.getByLabelText('Адрес')).toHaveTextContent('unit%3A14'))
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.copyAggregate)?.[0].data,
    ).toMatchObject({placement_id: 1, afterUnitId: 13, autoIdentity: true})
})

test('смена сессии во время чтения списка отменяет запись и очищает буфер', async () => {
    const {user, request} = setup()
    const transport = request.getMockImplementation()!
    await menu('Насос')
    await user.click(screen.getByRole('menuitem', {name: 'Копировать'}))
    request.mockImplementationOnce((args, parse) => {
        useSessionStore
            .getState()
            .setSession({user: {id: 99, login: 'other', name: 'Другой'}, token: 'test'})
        return transport(args, parse)
    })
    try {
        await menu('Цех')
        await user.click(screen.getByRole('menuitem', {name: 'Вставить'}))
        await menu('Цех')
        expect(request.mock.calls.some(([args]) => args.method === apiMethods.copyAggregate)).toBe(
            false,
        )
        expect(screen.getByRole('menuitem', {name: 'Вставить'})).toHaveAttribute('data-disabled')
        expect(screen.getByLabelText('Адрес')).toBeEmptyDOMElement()
    } finally {
        useSessionStore.getState().clearSession()
    }
})
