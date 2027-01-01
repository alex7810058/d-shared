import {act, fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {placementFixture} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {apiIfaces, apiMethods, queryClient, queryKeys} from '@/shared/api'

import {selected, standardFixture, standardTransport} from './fixtures/standard-transport'

const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    useSessionStore.getState().clearSession()
    routers.splice(0).forEach((router) => router.dispose())
})

test('создание из R13 и повторное открытие сохраняют состав, свойства и рисунки', async () => {
    const source = structuredClone(standardFixture)
    const {request, state} = standardTransport(source)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (args.iface === apiIfaces.unitPlacement)
            return Promise.resolve(parse([placementFixture]))
        return transport(args, parse)
    })
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Тест'}, token: 'test'})
    const router = createMemoryRouter(routes, {initialEntries: ['/database?node=placement:14']})
    routers.push(router)
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Цех'}))
    await user.click(screen.getByRole('button', {name: 'Создать агрегат'}))
    await user.click(await screen.findByRole('button', {name: 'Эталон'}))
    await user.click(await screen.findByRole('option', {name: '5 — Образец'}))
    await user.type(screen.getByLabelText('Название'), 'CODEX_TEST Насос')
    await user.type(screen.getByLabelText('Идентификатор'), 'CODEX_TEST_42')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    // После обновления дерева созданная машина выбирается автоматически.
    expect(
        await screen.findByRole('button', {
            name: 'CODEX_TEST_42 - CODEX_TEST Насос',
            current: true,
        }),
    ).toBeInTheDocument()
    expect(await screen.findByLabelText('Название блока')).toHaveValue('Двигатель')
    await user.click(screen.getByRole('link', {name: 'Главная'}))
    await act(async () => {
        queryClient.removeQueries({queryKey: queryKeys.equipment.units})
        queryClient.removeQueries({queryKey: queryKeys.database.aggregateProperties(42)})
    })
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    expect(await screen.findByLabelText('Название блока')).toHaveValue('Двигатель')
    fireEvent.contextMenu(screen.getByRole('button', {name: 'CODEX_TEST_42 - CODEX_TEST Насос'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    const dialog = await screen.findByRole('dialog', {name: 'Свойства агрегата'})
    expect(await within(dialog).findByLabelText('Макс. период между осмотрами (дней)')).toHaveValue(
        101,
    )
    expect(within(dialog).getByRole('checkbox', {name: 'Мониторинг'})).toBeChecked()
    expect(within(dialog).getByLabelText('Эталон')).toHaveValue(String(selected.etalonId))
    expect(within(dialog).getByLabelText('Эталон')).toHaveAttribute('readonly')
    await user.click(within(dialog).getByRole('button', {name: 'Выйти'}))
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    expect(
        await screen.findByRole('button', {name: 'Тестовый дефект на опоре 1'}),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Функциональная'}))
    expect(await screen.findByAltText('Функциональная схема')).toHaveAttribute(
        'src',
        source.images.functional,
    )
    await user.click(screen.getByRole('tab', {name: 'Кинематическая'}))
    expect(await screen.findByAltText('Кинематическая схема')).toHaveAttribute(
        'src',
        source.images.cinematic,
    )
    expect(state.unit?.fulcrums).toEqual(source.configuration.fulcrums)
    expect(
        request.mock.calls.filter(
            ([args]) =>
                args.iface === apiIfaces.unit && args.method === apiMethods.createUnitFromEtalon,
        ),
    ).toHaveLength(1)
    expect(source).toEqual(standardFixture)
}, 30_000)
