import {waitFor, act, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'
import {z} from 'zod'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {
    placementFixture,
    unitFixture,
} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {processorGraph, processorRule, resolvedProcessors} from './fixtures/processor-choices'

const routers: ReturnType<typeof createMemoryRouter>[] = []
beforeEach(() => {
    vi.spyOn(toast, 'success').mockReturnValue('test')
    vi.spyOn(toast, 'error').mockReturnValue('test')
})

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    useSessionStore.getState().clearSession()
    routers.splice(0).forEach((router) => router.dispose())
})

async function createUnitWithFirstBlock() {
    let stored: Record<string, unknown> | undefined
    let masterShaftNo: number | null = null
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getReferenceDefects)
            return parse(
                processorGraph(
                    [processorRule(20, 'Тестовый дефект'), processorRule(21, 'Другое правило')],
                    [
                        [10, [20]],
                        [12, [21]],
                    ],
                ),
            )
        if (args.method === apiMethods.listEtalons)
            return parse({contractVersion: 1, items: [], databaseWritePerformed: false})
        if (args.iface === 'unitPlacement') return parse([placementFixture])
        if (args.iface === 'catalog')
            return parse([
                {
                    id: 1,
                    type: 'diag_state',
                    cid: 'TEST_DS_MAIN',
                    name: 'Дефекты',
                    description: null,
                    is_editable_by_user: false,
                },
                {
                    id: 2,
                    type: 'bearing',
                    cid: 'BR',
                    name: 'Подшипники',
                    description: null,
                    is_editable_by_user: false,
                },
            ])
        if (args.iface === 'catalog_category')
            return parse([
                {
                    id: 7,
                    catalog_id: 1,
                    parent_id: null,
                    name: 'Подшипники скольжения',
                    path: null,
                    ciid: null,
                    order_index: 0,
                    deleted_at: null,
                },
            ])
        if (args.iface === 'catalog_item')
            return parse([
                {
                    id: 10,
                    catalog_id: 1,
                    catalog_category_id: 7,
                    parent_id: null,
                    name: 'Тестовый дефект',
                    path: null,
                    ciid: null,
                    details: null,
                    order_index: 0,
                    deleted_at: null,
                },
                {
                    id: 11,
                    catalog_id: 2,
                    catalog_category_id: null,
                    parent_id: null,
                    name: '6205',
                    path: null,
                    ciid: null,
                    details: {kind: 'rolling', d_in_mm: 25, d_out_mm: 52},
                    order_index: 0,
                    deleted_at: null,
                },
                {
                    id: 12,
                    catalog_id: 1,
                    catalog_category_id: null,
                    parent_id: null,
                    name: 'Другое правило',
                    path: null,
                    ciid: null,
                    details: null,
                    order_index: 1,
                    deleted_at: null,
                },
            ])
        if (args.method === 'getMeasureRoutes' || args.method === 'getDiagnosticRoutes')
            return parse([])
        if (args.iface === 'unit' && args.method === 'getList') return parse(stored ? [stored] : [])
        if (
            args.method === apiMethods.getProperties ||
            args.method === apiMethods.updateProperties
        ) {
            const shafts = aggregateDraftApi.parse([stored], 42).shafts
            if (args.method === apiMethods.updateProperties) {
                masterShaftNo = z
                    .object({properties: z.object({masterShaftNo: z.number().nullable()})})
                    .parse(args.data).properties.masterShaftNo
            }
            return parse({
                contractVersion: 3,
                id: 42,
                name: stored?.name,
                unitid: stored?.unitid,
                rawMaxInspectIntervalDays: 100,
                properties: {masterShaftNo, monitoring: false, reportId: -1},
                availableMasterShafts: shafts.map((s) => ({id: s.id, number: Number(s.number)})),
            })
        }
        if (args.iface === 'unit' && args.method === 'create') {
            const input = z
                .object({name: z.string(), unitid: z.string(), placement_id: z.number()})
                .parse(args.data)
            masterShaftNo = z
                .object({properties: z.object({masterShaftNo: z.number()})})
                .parse(args.data).properties.masterShaftNo
            stored = {...unitFixture, id: 42, blocks: [], ...input}
            return parse(stored)
        }
        if (args.method === apiMethods.prepareAggregateFulcrums) {
            const item = z.looseObject({id: z.string()})
            const draft = z
                .strictObject({
                    id: z.literal(42),
                    blocks: z.array(item),
                    shafts: z.array(item),
                    fulcrums: z.array(item),
                })
                .parse((args.data as {unit: unknown}).unit)
            return parse({
                contractVersion: 1,
                uid: 42,
                fulcrums: draft.fulcrums.map((f) => ({
                    fulcrumId: f.id,
                    blockId: String(f.block),
                    number: Number(f.number),
                })),
                fulcrumCount: draft.fulcrums.length,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {
                    blocks: draft.blocks,
                    shafts: draft.shafts,
                    fulcrums: draft.fulcrums,
                },
            })
        }
        if (args.iface === 'unit' && args.method === 'update') {
            const data = args.data as Record<string, unknown>
            stored = {...stored, ...data, transmissions: JSON.parse(String(data.transmissions))}
            for (const key of ['bearings', 'supplements', 'possible_defects'])
                if (typeof data[key] === 'string') stored[key] = JSON.parse(data[key])
            if (typeof data.possible_defects === 'string')
                stored.possible_defects = resolvedProcessors(data)
            return parse({id: 42})
        }
        throw Error(`Неожиданный запрос ${args.iface}.${args.method}`)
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
    await screen.findByRole('button', {name: 'Эталон'})
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByText('Введите название')).toBeInTheDocument()
    expect(request.mock.calls.filter(([args]) => args.method === 'create')).toHaveLength(0)
    await user.type(screen.getByLabelText('Название'), 'CODEX_TEST Насос')
    await user.type(screen.getByLabelText('Идентификатор'), 'CODEX_TEST_42')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(router.state.location.search).toContain('node=unit%3A42'))
    expect(
        await screen.findByRole('button', {name: 'CODEX_TEST_42 - CODEX_TEST Насос'}),
    ).toBeVisible()
    const main = screen.getByRole('main')
    await user.click(await within(main).findByRole('button', {name: 'Добавить блок'}))
    return {user, main, request, readUnit: () => stored, readMaster: () => masterShaftNo}
}

test('рабочий блок получает 7,1 мм/с, а введённые нули снимают предел и диапазон', async () => {
    const {user, main, request, readUnit} = await createUnitWithFirstBlock()
    const labels = ['Макс. виброскорость, мм/с', 'Нижняя граница', 'Верхняя граница']
    const checkDefaults = (speed: string) => {
        expect(screen.getByLabelText('Номер блока')).toHaveValue(1)
        expect(screen.getByLabelText('Название блока')).toHaveValue('Блок 1')
        expect(screen.getByRole('combobox', {name: 'Тип блока'})).toHaveTextContent(
            'Двигатель асинхронный',
        )
        expect(screen.getByLabelText('Межремонтный период, час')).toHaveValue(9000)
        expect(screen.getByLabelText('Первый вал')).toHaveValue(1)
        expect(screen.getByLabelText('Первая опора')).toHaveValue(1)
        expect(screen.getByLabelText(labels[0]!)).toHaveValue(speed)
        for (const label of labels.slice(1)) expect(screen.getByLabelText(label)).toHaveValue(0)
    }
    checkDefaults('7,1')
    const save = within(main).getByRole('button', {name: 'Сохранить'})
    for (const label of labels) {
        const field = screen.getByLabelText(label)
        await user.clear(field)
        await user.type(field, '0')
    }
    expect(request.mock.calls.filter(([args]) => args.method === apiMethods.update)).toHaveLength(0)
    await user.click(save)
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const block = aggregateDraftApi.parse([readUnit()], 42).blocks[0]
    expect(block?.btwRepair).toBe(9000)
    for (const key of ['maxSpeed', 'foMin', 'foMax']) expect(block).not.toHaveProperty(key)
    await user.click(screen.getByRole('link', {name: 'Главная'}))
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.equipment.units}))
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    await screen.findByLabelText('Название блока')
    checkDefaults('0')
})

test('создание, общая запись конфигурации и повторное открытие проходят через рабочий маршрут', async () => {
    const {user, main, request, readUnit, readMaster} = await createUnitWithFirstBlock()
    expect(within(main).getByLabelText('Межремонтный период, час')).toHaveValue(9000)
    await user.clear(within(main).getByLabelText('Название блока'))
    await user.type(within(main).getByLabelText('Название блока'), 'Двигатель')
    for (const label of ['Макс. виброскорость, мм/с', 'Нижняя граница', 'Верхняя граница'])
        await user.clear(within(main).getByLabelText(label))
    await user.type(within(main).getByLabelText('Макс. виброскорость, мм/с'), '8.3')
    await user.type(within(main).getByLabelText('Нижняя граница'), '46')
    await user.type(within(main).getByLabelText('Верхняя граница'), '45')
    await user.click(within(main).getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Верхняя граница')),
    )
    expect(request.mock.calls.filter(([args]) => args.method === 'update')).toHaveLength(0)
    await user.clear(within(main).getByLabelText('Нижняя граница'))
    await user.type(within(main).getByLabelText('Нижняя граница'), '41')
    await user.click(within(main).getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.click(within(main).getByRole('button', {name: 'Добавить вал'}))
    expect(readMaster()).toBe(1)
    await user.clear(within(main).getByLabelText('Название вала sh1'))
    await user.type(within(main).getByLabelText('Название вала sh1'), 'Вал двигателя')
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.click(screen.getByRole('button', {name: 'Добавить довесок'}))
    await user.clear(screen.getByLabelText('Количество рабочих тел'))
    await user.type(screen.getByLabelText('Количество рабочих тел'), '8')
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    await user.type(screen.getAllByLabelText(/Вертикальная чувствительность/)[0]!, '12')
    expect(screen.getAllByRole('button', {name: 'Добавить подшипник'})).toHaveLength(2)
    await user.click(screen.getAllByRole('button', {name: 'Добавить подшипник'})[0]!)
    await user.keyboard('{Escape}')
    expect(screen.getAllByRole('button', {name: 'Добавить подшипник'})).toHaveLength(2)
    await user.click(screen.getAllByRole('button', {name: 'Добавить подшипник'})[0]!)
    const bearingSearch = await screen.findByRole('combobox', {name: 'Название подшипника'})
    expect(bearingSearch).toHaveFocus()
    expect(bearingSearch).not.toHaveAttribute('placeholder')
    await user.type(screen.getByRole('combobox', {name: 'Название подшипника'}), '620')
    await user.click(screen.getByRole('option', {name: /6205/}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    expect(screen.getByRole('button', {name: '6205'})).toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await user.click(screen.getByRole('button', {name: 'Добавить дефект'}))
    await user.click(await screen.findByRole('button', {name: 'Подшипники скольжения'}))
    await user.click(await screen.findByRole('checkbox', {name: /^Тестовый дефект ·/}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await user.click(screen.getByRole('button', {name: 'Добавить дефект'}))
    const addDefect = within(screen.getByRole('dialog', {name: 'Выберите процессор'}))
    expect(
        addDefect.getByRole('button', {name: 'Подшипники скольжения', pressed: true}),
    ).toBeVisible()
    expect(addDefect.getByRole('checkbox', {name: 'Все'})).not.toBeChecked()
    expect(addDefect.getByRole('checkbox', {name: /^Тестовый дефект ·/})).not.toBeChecked()
    expect(addDefect.queryByRole('checkbox', {name: /^Другое правило ·/})).not.toBeInTheDocument()
    await user.click(addDefect.getByRole('button', {name: 'Отмена'}))
    await user.click(screen.getByRole('checkbox', {name: 'Опора 1'}))
    await user.click(
        screen.getByRole('button', {name: 'Сменить процессор: Тестовый дефект на опоре 1'}),
    )
    expect(await screen.findByRole('checkbox', {name: /^Тестовый дефект ·/})).toBeChecked()
    await user.click(screen.getByRole('checkbox', {name: 'Все'}))
    await user.click(screen.getByRole('checkbox', {name: /^Другое правило ·/}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await user.click(screen.getByRole('button', {name: 'Другое правило на опоре 1'}))
    expect(screen.getByRole('checkbox', {name: 'Опора 1'})).toBeChecked()
    await user.click(within(main).getByRole('tab', {name: 'Передачи'}))
    for (const type of ['Зубчатая', 'Ременная', 'Муфта']) {
        await user.click(within(main).getByRole('button', {name: 'Добавить'}))
        await user.clear(within(main).getByLabelText(/Ведущий элемент/))
        await user.type(within(main).getByLabelText(/Ведущий элемент/), '1')
        await user.clear(within(main).getByLabelText(/Ведомый элемент/))
        await user.type(within(main).getByLabelText(/Ведомый элемент/), '3000')
        if (type !== 'Зубчатая') {
            await user.click(within(main).getByRole('combobox', {name: /Тип передачи/}))
            await user.click(screen.getByRole('option', {name: type}))
        }
        await user.click(within(main).getByRole('button', {name: 'Подтвердить передачу'}))
    }
    await user.click(within(main).getByRole('tab', {name: 'Валы'}))
    await user.click(within(main).getByRole('button', {name: 'Добавить вал'}))
    await user.click(within(main).getByRole('combobox', {name: 'Ведущий вал sh2'}))
    await user.click(screen.getByRole('option', {name: 'Вал двигателя / Двигатель'}))
    expect(within(main).getByRole('combobox', {name: 'Ведущий вал sh2'})).toHaveTextContent(
        'Вал двигателя / Двигатель',
    )
    expect(within(main).getByRole('combobox', {name: 'Передача вала sh2'})).toHaveTextContent(
        'Без передачи',
    )
    await user.click(within(main).getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const savedBlocks = aggregateDraftApi.parse([readUnit()], 42).blocks
    expect(readMaster()).toBe(1)
    expect(
        request.mock.calls.filter(([args]) => args.method === apiMethods.updateProperties),
    ).toHaveLength(0)
    expect(savedBlocks).toMatchObject([{name: 'Двигатель', maxSpeed: 8.3, foMin: 41, foMax: 45}])
    for (const key of ['maxVibration', 'lowerBound', 'upperBound']) {
        expect(savedBlocks[0]).not.toHaveProperty(key)
    }
    expect(readUnit()?.shafts).toContainEqual(
        expect.objectContaining({id: 'sh2', drivingShaft: 'sh1'}),
    )
    expect(
        ((readUnit()?.shafts ?? []) as Record<string, unknown>[]).find((s) => s.id === 'sh2')
            ?.transmission,
    ).toBeFalsy()
    await user.click(screen.getByRole('link', {name: 'Главная'}))
    await act(async () => queryClient.removeQueries({queryKey: queryKeys.equipment.units}))
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    await screen.findByLabelText('Название блока')
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    expect(screen.getByRole('combobox', {name: 'Ведущий вал sh2'})).toHaveTextContent(
        'Вал двигателя / Двигатель',
    )
    expect(screen.getByRole('combobox', {name: 'Передача вала sh2'})).toHaveTextContent(
        'Без передачи',
    )
    await user.click(screen.getByRole('combobox', {name: 'Передача вала sh2'}))
    await user.click(screen.getByRole('option', {name: 'ЗП N=1/3000'}))
    expect(request.mock.calls.filter(([args]) => args.method === 'update')).toHaveLength(1)
    await user.click(within(screen.getByRole('main')).getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(request.mock.calls.filter(([args]) => args.method === 'create')).toHaveLength(1)
    expect(request.mock.calls.filter(([args]) => args.method === 'update')).toHaveLength(2)
    await user.click(screen.getByRole('link', {name: 'Главная'}))
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.equipment.units}))
    await user.click(screen.getByRole('link', {name: 'Рабочая база'}))
    expect(await screen.findByLabelText('Название блока')).toHaveValue('Двигатель')
    expect(screen.getByLabelText('Межремонтный период, час')).toHaveValue(9000)
    expect(screen.getByLabelText('Макс. виброскорость, мм/с')).toHaveValue('8,3')
    expect(screen.getByLabelText('Нижняя граница')).toHaveValue(41)
    expect(screen.getByLabelText('Верхняя граница')).toHaveValue(45)
    expect(readUnit()?.transmissions).toMatchObject([
        {type: 'gear', ratio: String(1 / 3000), master: 'sh1', slave: 'sh2'},
        {type: 'belt', ratio: String(1 / 3000)},
        {type: 'sleeve', ratio: '1'},
    ])
    await user.click(screen.getByRole('tab', {name: 'Передачи'}))
    for (const name of ['ЗП N=1/3000', 'РП N=1/3000', 'Мф N=1']) {
        await user.click(screen.getByRole('button', {name: 'Редактировать передачу ' + name}))
        expect(screen.getByLabelText(/Передаточное отношение/)).toHaveValue(
            name === 'Мф N=1' ? 1 : 1 / 3000,
        )
        await user.click(screen.getByRole('button', {name: 'Подтвердить передачу'}))
    }
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    expect(screen.getByLabelText('Название вала sh1')).toHaveValue('Вал двигателя')
    expect(screen.getByRole('combobox', {name: 'Ведущий вал sh2'})).toHaveTextContent(
        'Вал двигателя / Двигатель',
    )
    expect(screen.getByRole('combobox', {name: 'Передача вала sh2'})).toHaveTextContent(
        'ЗП N=1/3000',
    )
    expect(screen.getByRole('button', {name: 'Колесо 8'})).toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    expect(screen.getByRole('button', {name: 'Другое правило на опоре 1'})).toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    expect(screen.getAllByLabelText(/Вертикальная чувствительность/)[0]).toHaveValue(12)
    expect(screen.getByRole('button', {name: '6205'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Выбрать подшипник'})).not.toBeInTheDocument()
    expect(readUnit()?.bearings).toHaveLength(1)
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    await user.type(screen.getByLabelText('Название вала sh1'), ' ОТМЕНА')
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    await openFulcrums(user)
    await user.click(screen.getByRole('button', {name: 'Добавить опору'}))
    await openFulcrums(user)
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    await openFulcrums(user)
    expect(screen.queryAllByLabelText(/Номер опоры/)).toHaveLength(4)
    await user.click(screen.getByRole('tab', {name: 'Валы'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать вал/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Довески', expanded: false}))
        await user.click(section)
    expect(screen.getByLabelText('Название вала sh1')).toHaveValue('Вал двигателя')
    expect(request.mock.calls.filter(([args]) => args.method === 'update')).toHaveLength(2)
}, 60_000)

async function openFulcrums(user: ReturnType<typeof userEvent.setup>) {
    for (const card of screen.queryAllByRole('button', {name: /Редактировать опору/}))
        await user.click(card)
    for (const label of ['Чувствительность датчиков', 'Подшипники'])
        for (const section of screen.queryAllByRole('button', {name: label, expanded: false}))
            await user.click(section)
}
