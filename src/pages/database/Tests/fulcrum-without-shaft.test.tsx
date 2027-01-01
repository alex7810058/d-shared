import {waitFor, act, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'
import {z} from 'zod'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {unitFixture} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'

import {removalPreview} from './fixtures/shaft-removal'

beforeEach(() => {
    vi.spyOn(toast, 'success').mockReturnValue('test')
    vi.spyOn(toast, 'error').mockReturnValue('test')
})

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    useSessionStore.getState().clearSession()
})

test('опора без вала сохраняется и открывается повторно в своём блоке', async () => {
    let stored: Record<string, unknown> = {
        ...structuredClone(unitFixture),
        id: 42,
        shafts: [],
        fulcrums: [],
    }
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (
            args.iface === 'unitPlacement' ||
            args.iface === 'catalog' ||
            args.iface === 'catalog_item' ||
            args.iface === 'catalog_category' ||
            args.iface === 'unitPicture'
        )
            return parse([])
        if (args.iface === 'unit' && args.method === 'getList')
            return parse([structuredClone(stored)])
        if (args.method === 'prepareAggregateFulcrums') {
            const draft = (
                args.data as {
                    unit: {
                        blocks: unknown[]
                        shafts: unknown[]
                        fulcrums: {id: string; block: string; number: number}[]
                    }
                }
            ).unit
            const fulcrums = draft.fulcrums.map((f) => ({
                fulcrumId: f.id,
                blockId: f.block,
                number: Number(f.number),
            }))
            return parse({
                contractVersion: 1,
                uid: 42,
                fulcrums,
                fulcrumCount: fulcrums.length,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: draft,
            })
        }
        if (args.iface === 'unit' && args.method === 'update') {
            const data = args.data as Record<string, unknown>
            stored = {...stored, ...data, transmissions: JSON.parse(String(data.transmissions))}
            return parse({id: 42})
        }
        if (args.method === 'getMeasureRoutes' || args.method === 'getDiagnosticRoutes')
            return parse([])
        throw Error(`Неожиданный запрос ${args.iface}.${args.method}`)
    })
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Тест'}, token: 'test'})
    const router = createMemoryRouter(routes, {initialEntries: ['/database?node=unit:42']})
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', {name: 'Опоры'}))
    await user.click(screen.getByRole('button', {name: 'Добавить опору'}))
    expect(screen.getByLabelText(/Номер опоры/)).toHaveValue(1)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(stored.fulcrums).toMatchObject([{block: 'b1', shaft: '', number: 1}])
    await user.click(screen.getByRole('link', {name: 'Главная'}))
    await act(async () => queryClient.removeQueries({queryKey: queryKeys.equipment.units}))
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    await user.click(await screen.findByRole('tab', {name: 'Опоры'}))
    expect(await screen.findByText('1: Опора 1')).toBeInTheDocument()
    router.dispose()
}, 30_000)

test('после записи удаления вала его опора отсутствует при повторном открытии', async () => {
    let masterShaftNo: number | null = 1
    let stored: Record<string, unknown> = {
        ...structuredClone(unitFixture),
        id: 42,
        shafts: [{id: 's1', block: 'b1', number: '1', name: 'Вал 1'}],
        fulcrums: [
            {
                id: 'f1',
                shaft: 's1',
                block: 'b1',
                number: 1,
                name: '',
                axialSensitivity: 0,
                verticalSensitivity: 0,
                horizontalSensitivity: 0,
            },
        ],
    }
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (
            args.iface === 'unitPlacement' ||
            args.iface === 'catalog' ||
            args.iface === 'catalog_item' ||
            args.iface === 'catalog_category' ||
            args.iface === 'unitPicture'
        )
            return parse([])
        if (args.method === apiMethods.previewShaftRemoval)
            return parse(removalPreview(42, 1, args.data))
        if (args.iface === 'unit' && args.method === 'getList')
            return parse([structuredClone(stored)])
        if (args.method === 'getMeasureRoutes' || args.method === 'getDiagnosticRoutes')
            return parse([])
        if (
            args.method === apiMethods.getProperties ||
            args.method === apiMethods.updateProperties
        ) {
            if (args.method === apiMethods.updateProperties) {
                masterShaftNo = z
                    .object({id: z.literal(42), properties: z.object({masterShaftNo: z.null()})})
                    .parse(args.data).properties.masterShaftNo
            }
            return parse({
                contractVersion: 3,
                id: 42,
                properties: {masterShaftNo},
                availableMasterShafts: [],
            })
        }
        if (args.method === 'prepareAggregateFulcrums') {
            const draft = (
                args.data as {
                    unit: {
                        blocks: unknown[]
                        shafts: unknown[]
                        fulcrums: {id: string; block: string; number: number}[]
                    }
                }
            ).unit
            return parse({
                contractVersion: 1,
                uid: 42,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: draft,
            })
        }
        if (args.iface === 'unit' && args.method === 'update') {
            const data = args.data as Record<string, unknown>
            if (data.shaftRemoval) masterShaftNo = null
            stored = {...stored, ...data, transmissions: JSON.parse(String(data.transmissions))}
            return parse({id: 42})
        }
        throw Error(`Неожиданный запрос ${args.iface}.${args.method}`)
    })
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Тест'}, token: 'test'})
    const router = createMemoryRouter(routes, {initialEntries: ['/database?node=unit:42']})
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', {name: 'Валы'}))
    await user.click(screen.getByRole('button', {name: 'Удалить вал s1'}))
    await user.click(screen.getByRole('button', {name: 'Удалить'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(stored.shafts).toEqual([])
    expect(masterShaftNo).toBeNull()
    expect(stored.fulcrums).toEqual([])
    await user.click(screen.getByRole('link', {name: 'Главная'}))
    await act(async () => queryClient.removeQueries({queryKey: queryKeys.equipment.units}))
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    await user.click(await screen.findByRole('tab', {name: 'Опоры'}))
    expect(screen.queryByRole('button', {name: /Редактировать опору/})).toBeNull()
    router.dispose()
}, 30_000)
