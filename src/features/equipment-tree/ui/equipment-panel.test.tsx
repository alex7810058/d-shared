import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter, useLocation} from 'react-router'
import {expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'
import {paths} from '@/shared/config/routes'
import {ContextMenuContent, ContextMenuItem} from '@/shared/ui/context-menu'

import {EquipmentPanel} from './EquipmentPanel'
const noop = () => {}
const tree = {
    tab: 'aggregates' as const,
    setTab: noop,
    records: [],
    nodes: [],
    selected: null,
    selectedPath: [],
    search: '',
    state: 'empty' as const,
    expanded: new Set<string>(),
    select: noop,
    forget: noop,
    setSearch: noop,
    toggle: noop,
    retry: noop,
}

function LocationProbe() {
    const {search, state} = useLocation()
    return <output aria-label="Восстановленный адрес">{JSON.stringify({search, state})}</output>
}

test.each([
    {tab: 'aggregates' as const, nodeKey: 'node'},
    {tab: 'standards' as const, nodeKey: 'referenceNode'},
])(
    'сохраняет сообщение об отсутствующем объекте после восстановления $tab',
    async ({tab, nodeKey}) => {
        function panel(state: 'loading' | 'empty') {
            return (
                <MemoryRouter
                    initialEntries={[
                        {
                            pathname: paths.database,
                            search: `?${nodeKey}=missing&keep=1`,
                            state: {restoringWorkspace: true},
                        },
                    ]}
                >
                    <EquipmentPanel tree={{...tree, tab, state}} />
                    <LocationProbe />
                </MemoryRouter>
            )
        }
        const view = render(panel('loading'))
        expect(
            screen.queryByText('Сохранённый объект не найден или недоступен.'),
        ).not.toBeInTheDocument()
        expect(screen.getByLabelText('Восстановленный адрес')).toHaveTextContent(
            `${nodeKey}=missing`,
        )
        view.rerender(panel('empty'))
        await waitFor(() =>
            expect(screen.getByLabelText('Восстановленный адрес')).toHaveTextContent(
                '{"search":"?keep=1","state":null}',
            ),
        )
        expect(screen.getByText('Сохранённый объект не найден или недоступен.')).toBeVisible()
    },
)
test.each(Object.values(paths).filter((path) => path !== paths.database))(
    'скрывает переключатель оборудования на странице %s',
    (path) => {
        render(
            <MemoryRouter initialEntries={[path]}>
                <EquipmentPanel tree={tree} />
            </MemoryRouter>,
        )
        expect(screen.queryByRole('tablist', {name: 'Дерево оборудования'})).not.toBeInTheDocument()
        expect(screen.getByRole('region', {name: 'Дерево агрегатов'})).toBeInTheDocument()
    },
)
test('оставляет переключатель на странице рабочей базы', () => {
    render(
        <MemoryRouter initialEntries={[paths.database]}>
            <EquipmentPanel tree={tree} />
        </MemoryRouter>,
    )
    expect(screen.getByRole('tab', {name: 'Агрегаты'})).toBeInTheDocument()
    expect(screen.getByRole('tab', {name: 'Эталоны'})).toBeInTheDocument()
})

test.each([
    {
        tab: 'aggregates',
        available: true,
        imageIndex: 8,
        p: 3,
        s: 3,
        shape: 'path',
        color: 'text-critical-icon',
        description: 'Вероятность: высокая; сила: сильная',
    },
    {
        tab: 'aggregates',
        available: true,
        imageIndex: 3,
        p: 2,
        s: 2,
        shape: 'circle',
        color: 'text-warning-icon',
        description: 'Вероятность: средняя; сила: средняя',
    },
    {
        tab: 'aggregates',
        available: true,
        imageIndex: 6,
        p: 3,
        s: 1,
        shape: 'path',
        color: 'text-notify-icon',
        description: 'Вероятность: высокая; сила: слабая',
    },
    {tab: 'aggregates', available: true, imageIndex: 1, p: 0, s: 0},
    {tab: 'aggregates', available: true, imageIndex: 1, p: 1, s: 3},
    {tab: 'aggregates', available: true, imageIndex: 5, p: 3, s: 0},
    {tab: 'aggregates', available: false, imageIndex: null, p: 3, s: 3},
    {tab: 'aggregates', available: true, imageIndex: 9, p: 3, s: 3},
    {tab: 'aggregates', available: false, imageIndex: null, p: 0, s: 0, requestFailed: true},
    {tab: 'standards', available: true, imageIndex: 8, p: 3, s: 3},
] as const)('использует значок со схемы при $tab / $available / $p / $s', async (scenario) => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) => {
        if ('requestFailed' in scenario) throw new Error('Сеть недоступна')
        return parse({
            contractVersion: 1,
            uid: 8,
            available: scenario.available,
            imageIndex: scenario.imageIndex,
            probabilityLevel: scenario.p,
            strengthLevel: scenario.s,
            diagnosisRunId: '10001',
            latestPersistedDiagnosisTimestamp: '2026-11-24T14:52:39.000000Z',
            contributingDefects: [],
        })
    })
    const client = new QueryClient()
    const view = render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[paths.database]}>
                <EquipmentPanel
                    tree={{
                        ...tree,
                        tab: scenario.tab,
                        state: 'ready',
                        nodes: [
                            {
                                id: 'unit:8',
                                sourceId: '8',
                                name: 'дв-8',
                                parentId: null,
                                order: 0,
                                kind: 'unit',
                                children: [],
                            },
                        ],
                    }}
                />
            </MemoryRouter>
        </QueryClientProvider>,
    )

    try {
        const row = screen.getByRole('button', {name: 'дв-8'})
        const expectedDescription =
            scenario.tab === 'standards'
                ? null
                : 'description' in scenario
                  ? scenario.description
                  : scenario.available && scenario.imageIndex !== 9
                    ? 'Нет предупреждения по последнему диагнозу'
                    : 'Нет данных о состоянии агрегата'
        const expectedRequests =
            scenario.tab === 'aggregates'
                ? [
                      {
                          iface: apiIfaces.diaes,
                          method: apiMethods.getLegacyTreeState,
                          data: {uid: 8, latestDiagnosisOnly: true},
                      },
                  ]
                : []
        await waitFor(() => {
            expect(client.isFetching()).toBe(0)
            expect(request.mock.calls.map(([input]) => input)).toEqual(expectedRequests)
            const icon = row.querySelector('svg[aria-label]')
            expect(row.querySelectorAll('svg')).toHaveLength(expectedDescription ? 1 : 0)
            expect(icon?.getAttribute('aria-label') ?? null).toBe(expectedDescription)
            expect(icon?.querySelector('circle, path')?.tagName ?? null).toBe(
                'shape' in scenario ? scenario.shape : expectedDescription ? 'circle' : null,
            )
            expect(icon?.getAttribute('class') ?? '').toContain(
                'color' in scenario ? scenario.color : '',
            )
            const descriptionId = row.getAttribute('aria-describedby')
            expect(descriptionId && document.getElementById(descriptionId)?.id).toBe(
                scenario.tab === 'aggregates' ? descriptionId : null,
            )
            expect(row).toHaveAccessibleDescription(expectedDescription ?? 'дв-8')
        })
    } finally {
        view.unmount()
        request.mockRestore()
        client.clear()
    }
})

const actionNodes = [
    {
        id: 'unit:1',
        sourceId: '1',
        name: 'Насос',
        kind: 'unit' as const,
        parentId: null,
        order: 0,
        children: [],
    },
    {
        id: 'placement:1',
        sourceId: '1',
        name: 'Цех',
        kind: 'placement' as const,
        parentId: null,
        order: 0,
        children: [],
    },
]

function renderActions(ui: Parameters<typeof render>[0]) {
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    client.setQueryData(queryKeys.equipment.legacyTreeState(1), null)
    return render(ui, {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
}

test.each(Object.values(paths).filter((path) => path !== paths.database))(
    'контекстное меню агрегата и группы недоступно на странице %s',
    (path) => {
        renderActions(
            <MemoryRouter initialEntries={[path]}>
                <EquipmentPanel
                    tree={{...tree, nodes: actionNodes, state: 'ready'}}
                    renderUnitActions={() => (
                        <ContextMenuContent>
                            <ContextMenuItem>Копировать</ContextMenuItem>
                        </ContextMenuContent>
                    )}
                    renderPlacementActions={() => (
                        <ContextMenuContent>
                            <ContextMenuItem>Вставить</ContextMenuItem>
                        </ContextMenuContent>
                    )}
                />
            </MemoryRouter>,
        )
        fireEvent.contextMenu(screen.getByRole('button', {name: 'Насос'}))
        expect(screen.queryByRole('menu')).not.toBeInTheDocument()
        fireEvent.contextMenu(screen.getByRole('button', {name: 'Цех'}))
        expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    },
)

test('контекстное меню агрегата и группы доступно в рабочей базе', async () => {
    renderActions(
        <MemoryRouter initialEntries={[paths.database]}>
            <EquipmentPanel
                tree={{...tree, nodes: actionNodes, state: 'ready'}}
                renderUnitActions={() => (
                    <ContextMenuContent>
                        <ContextMenuItem>Копировать</ContextMenuItem>
                    </ContextMenuContent>
                )}
                renderPlacementActions={() => (
                    <ContextMenuContent>
                        <ContextMenuItem>Вставить</ContextMenuItem>
                    </ContextMenuContent>
                )}
            />
        </MemoryRouter>,
    )
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Насос'}))
    expect(await screen.findByRole('menuitem', {name: 'Копировать'})).toBeVisible()
    await userEvent.setup().keyboard('{Escape}')
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Цех'}))
    expect(await screen.findByRole('menuitem', {name: 'Вставить'})).toBeVisible()
})

test('свойства не открываются из дерева вне рабочей базы без дополнительных действий', () => {
    renderActions(
        <MemoryRouter initialEntries={[paths.home]}>
            <EquipmentPanel tree={{...tree, nodes: actionNodes, state: 'ready'}} />
        </MemoryRouter>,
    )
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Насос'}))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
})
