import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {defaultHierarchy, saveApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {apiMethods, diezApi, queryClient} from '@/shared/api'

import {AggregateToolbar} from '../ui/actions/AggregateToolbar'

vi.mock('@/features/equipment-tree', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/equipment-tree')>()),
    useEquipmentSelection: () => ({
        tab: 'aggregates',
        selected: {kind: 'unit', sourceId: '12', parentId: 'placement:1'},
        selectedPath: ['Завод', 'Насос'],
    }),
}))

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

test('на панели отсутствует кнопка редактирования с карандашом', () => {
    render(
        <AppProviders>
            <MemoryRouter>
                <AggregateToolbar />
            </MemoryRouter>
        </AppProviders>,
    )
    expect(screen.queryByRole('button', {name: 'Редактировать агрегат'})).not.toBeInTheDocument()
})

test('применяет названия уровней в командах и заголовке создания', async () => {
    const user = userEvent.setup()
    const previous = useSessionStore.getState().user
    const id = 814
    useSessionStore.setState({user: {id, name: 'Оператор', login: 'test'}})
    saveApplicationSettings(id, {
        hierarchy: {plant: 'Площадка', house: 'Секция', unit: 'Механизм', object: 'Объект'},
    })
    const view = render(
        <AppProviders>
            <MemoryRouter>
                <AggregateToolbar />
            </MemoryRouter>
        </AppProviders>,
    )
    try {
        for (const name of ['Площадка', 'Секция', 'Механизм']) {
            const label = `Создать «${name}»`
            expect(screen.getByRole('button', {name: label})).toHaveAttribute('title', label)
        }
        await user.click(screen.getByRole('button', {name: 'Создать «Секция»'}))
        expect(screen.getByRole('dialog', {name: 'Создать «Секция»'})).toBeVisible()
    } finally {
        view.unmount()
        useSessionStore.setState({user: previous})
        saveApplicationSettings(id, {hierarchy: defaultHierarchy})
    }
})

test('создаёт агрегат в расположении выбранного агрегата со всеми свойствами', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'create') return parse({id: 13, name: 'Насос', unitid: 'pump-2'})
        if (args.method === apiMethods.getProperties)
            return parse({
                id: 13,
                name: 'Насос',
                unitid: 'pump-2',
                rawMaxInspectIntervalDays: 23,
                properties: {masterShaftNo: 1, monitoring: true, reportId: 2},
            })
        if (args.method === apiMethods.listEtalons)
            return parse({
                contractVersion: 1,
                items: [],
                reportOptions: [{id: 2, name: 'Средние', horizontal: 2, vertical: -1}],
                databaseWritePerformed: false,
            })
        throw new Error('Неожиданный запрос')
    })
    const user = userEvent.setup()
    render(
        <AppProviders>
            <MemoryRouter>
                <AggregateToolbar />
            </MemoryRouter>
        </AppProviders>,
    )
    await user.click(screen.getByRole('button', {name: 'Создать агрегат'}))
    expect(screen.getByRole('dialog', {name: 'Свойства агрегата'})).toBeVisible()
    expect(screen.getByLabelText('Задающий вал')).toHaveValue('1')
    await user.click(screen.getByLabelText('Шаблон протокола'))
    await user.click(await screen.findByRole('option', {name: 'Средние'}))
    await user.click(screen.getByRole('checkbox', {name: 'Мониторинг'}))
    const interval = screen.getByLabelText('Макс. период между осмотрами (дней)')
    await user.clear(interval)
    await user.type(interval, '23')
    await user.type(screen.getByLabelText('Название'), 'Насос')
    await user.type(screen.getByLabelText('Идентификатор'), 'pump-2')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                iface: 'unit',
                method: 'create',
                data: {
                    name: 'Насос',
                    unitid: 'pump-2',
                    placement_id: 1,
                    properties: {
                        maxInspectIntervalDays: 23,
                        masterShaftNo: 1,
                        monitoring: true,
                        reportId: 2,
                    },
                },
            }),
            expect.any(Function),
            expect.objectContaining({isCurrent: expect.any(Function)}),
        ),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('после подтверждения помечает агрегат удалённым', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'update') return parse({id: 12, deleted_at: '2026-10-28T12:00:00.000Z'})
        throw new Error('Неожиданный запрос')
    })
    const user = userEvent.setup()
    render(
        <AppProviders>
            <MemoryRouter>
                <AggregateToolbar />
            </MemoryRouter>
        </AppProviders>,
    )
    await user.click(screen.getByRole('button', {name: 'Удалить агрегат'}))
    await user.click(screen.getByRole('button', {name: 'Подтвердить удаление'}))
    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                iface: 'unit',
                method: 'update',
                data: {id: 12, deleted_at: expect.any(String)},
            }),
            expect.any(Function),
        ),
    )
})

test('не закрывает и не заменяет форму, пока создаётся агрегат', async () => {
    let finish!: (value: {id: number}) => void
    const pending = new Promise<{id: number}>((resolve) => {
        finish = resolve
    })
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.create) return parse(await pending)
        if (args.method === apiMethods.getProperties)
            return parse({
                id: 42,
                name: 'Насос',
                unitid: 'TEST',
                rawMaxInspectIntervalDays: 100,
                properties: {masterShaftNo: 1, monitoring: false, reportId: -1},
            })
        return parse({contractVersion: 1, databaseWritePerformed: false, items: []})
    })
    const user = userEvent.setup()
    render(
        <AppProviders>
            <MemoryRouter>
                <AggregateToolbar />
            </MemoryRouter>
        </AppProviders>,
    )
    await user.click(screen.getByRole('button', {name: 'Создать агрегат'}))
    await user.type(screen.getByLabelText('Название'), 'Насос')
    await user.type(screen.getByLabelText('Идентификатор'), 'TEST')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeVisible()
    expect(screen.getByLabelText('Название')).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Эталон'})).toBeDisabled()
    finish({id: 42})
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})
