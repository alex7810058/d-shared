import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {
    ConfigurationDraftProvider,
    usePublishConfigurationDraft,
} from '@/entities/machine-properties'
import {ApiResponseError, apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'
import {ContextMenu, ContextMenuTrigger} from '@/shared/ui/context-menu'

import {etalonFixture} from '../api/Tests/__fixtures__/etalon'
import {StandardContextActions} from './StandardContextActions'

afterEach(() => vi.restoreAllMocks())

test('контекстное удаление папки недоступно при защищённом черновике', async () => {
    render(
        <QueryClientProvider client={new QueryClient()}>
            <ContextMenu>
                <ContextMenuTrigger>Папка</ContextMenuTrigger>
                <StandardContextActions
                    nodeId="placement:standard:10"
                    kind="placement"
                    name="Папка"
                    refresh={() => {}}
                    protectedDraft
                />
            </ContextMenu>
        </QueryClientProvider>,
    )
    fireEvent.contextMenu(screen.getByText('Папка'))
    expect(await screen.findByRole('menuitem', {name: 'Удалить'})).toHaveAttribute('data-disabled')
})

test('удаление папки требует подтверждения и меняет только выбранную категорию', async () => {
    const user = userEvent.setup()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === 'catalog') return parse([{id: 7, type: 'unit_template'}])
        if (args.method === 'getList') return parse([{id: 10, catalog_id: 7, name: 'Папка'}])
        return parse(args.data)
    })
    render(
        <QueryClientProvider client={new QueryClient()}>
            <ContextMenu>
                <ContextMenuTrigger>Папка</ContextMenuTrigger>
                <StandardContextActions
                    nodeId="placement:standard:10"
                    kind="placement"
                    name="Папка"
                    refresh={() => {}}
                />
            </ContextMenu>
        </QueryClientProvider>,
    )
    fireEvent.contextMenu(screen.getByText('Папка'))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
    expect(request).not.toHaveBeenCalled()
    expect(
        screen.getByText(/Папка «Папка» вместе с подпапками и эталонами исчезнет из дерева/),
    ).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Удалить'}))
    await vi.waitFor(() =>
        expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
            iface: 'catalog_category',
            method: 'update',
            data: {id: 10},
        }),
    )
})

function EditedStandard() {
    usePublishConfigurationDraft({
        id: 20,
        standardRevision: 8,
        read: () => ({id: 20, name: 'Привод', blocks: [{id: 'b', lowerBound: '15'}]}),
    })
    return null
}

function renderEtalon(edited = false) {
    const client = new QueryClient()
    client.setQueryData(queryKeys.database.aggregate(20), {})
    client.setQueryData(queryKeys.database.standard('unit:standard:20'), {})
    client.setQueryData(queryKeys.equipment.standards, {})
    client.setQueryData(queryKeys.etalons, [])
    render(
        <QueryClientProvider client={client}>
            <ConfigurationDraftProvider>
                {edited && <EditedStandard />}
                <ContextMenu>
                    <ContextMenuTrigger>Насос</ContextMenuTrigger>
                    <StandardContextActions
                        nodeId="unit:standard:20"
                        revision={1}
                        kind="unit"
                        name="Насос"
                        refresh={() => {}}
                    />
                </ContextMenu>
            </ConfigurationDraftProvider>
        </QueryClientProvider>,
    )
    fireEvent.contextMenu(screen.getByText('Насос'))
    return client
}

test('имена и коды в подсказках эталона берутся из его базы, не из рабочих машин', async () => {
    const user = userEvent.setup()
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse(etalonFixture({unitid: 'ABC', name: 'Образец'})),
    )
    const client = renderEtalon()
    client.setQueryData(queryKeys.equipment.units, [
        {id: 2, unitid: 'WORK', name: 'Рабочая машина'},
    ])
    client.setQueryData(queryKeys.equipment.standards, {
        records: [
            {sourceId: '20', machineName: 'Образец', machineUnitId: 'ABC'},
            {sourceId: '21', machineName: 'Эталон тест', machineUnitId: 'STD'},
        ],
    })
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    await user.clear(await screen.findByLabelText('Название'))
    expect(await screen.findByRole('option', {name: 'Эталон тест'})).toBeVisible()
    expect(screen.queryByRole('option', {name: 'Рабочая машина'})).toBeNull()
    await user.click(screen.getByLabelText('Идентификатор'))
    await user.clear(screen.getByLabelText('Идентификатор'))
    expect(await screen.findByRole('option', {name: 'STD'})).toBeVisible()
    expect(screen.queryByRole('option', {name: 'WORK'})).toBeNull()
})

test('открытие свойств читает только выбранный R13, отмена не делает записей', async () => {
    const user = userEvent.setup()
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_args, parse) =>
            parse(etalonFixture({unitid: 'ABC', name: 'Образец', maxInspectIntervalDays: 0})),
        )
    renderEtalon()
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    expect(await screen.findByLabelText('Название')).toHaveValue('Образец')
    expect(screen.getByLabelText('Идентификатор')).not.toHaveAttribute('readonly')
    expect(screen.getByLabelText(/Макс. период/)).toHaveValue(0)
    await user.click(screen.getByRole('button', {name: 'Выйти'}))
    expect(request.mock.calls.map(([r]) => r)).toMatchObject([
        {method: apiMethods.getEtalon, data: {etalonId: 20}},
    ])
})

test('свойства пустого эталона после сохранения доступны при повторном открытии и не сбрасывают агрегат', async () => {
    const user = userEvent.setup()
    let card = etalonFixture()
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getEtalon) return parse(card)
        card = etalonFixture((args.data as {properties: Record<string, unknown>}).properties, 2)
        return parse({...card, changed: true, databaseWritePerformed: true})
    })
    const client = renderEtalon()
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    await user.type(await screen.findByLabelText('Название'), 'Образец')
    await user.clear(screen.getByLabelText('Идентификатор'))
    await user.type(screen.getByLabelText('Идентификатор'), 'ABC')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(client.getQueryState(queryKeys.database.aggregate(20))?.isInvalidated).toBe(false)
    for (const key of [
        queryKeys.etalons,
        queryKeys.equipment.standards,
        queryKeys.database.standard('unit:standard:20'),
    ]) {
        expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    }
    fireEvent.contextMenu(screen.getByText('Насос'))
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    expect(await screen.findByLabelText('Название')).toHaveValue('Образец')
    expect(screen.getByLabelText('Идентификатор')).toHaveValue('ABC')
})

test('при конфликте ревизии ввод остаётся в форме', async () => {
    const user = userEvent.setup()
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getEtalon) return parse(etalonFixture())
        throw new ApiResponseError('ETALON_REVISION_CONFLICT')
    })
    renderEtalon()
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    await user.type(await screen.findByLabelText('Название'), 'Мой вариант')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('Эталон изменился')
    expect(screen.getByLabelText('Название')).toHaveValue('Мой вариант')
})

test('удаление архивирует эталон только после подтверждения с ревизией дерева', async () => {
    const user = userEvent.setup()
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_args, parse) =>
            parse({...etalonFixture({}, 2), archived: true, databaseWritePerformed: true}),
        )
    renderEtalon()
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
    expect(request).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', {name: 'Удалить'}))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(request.mock.calls.map(([r]) => r)).toMatchObject([
        {method: apiMethods.archiveEtalon, data: {etalonId: 20, expectedRevision: 1}},
    ])
})
test('контекстное меню папки открывает создание подпапки', async () => {
    const user = userEvent.setup()
    render(
        <QueryClientProvider client={new QueryClient()}>
            <ContextMenu>
                <ContextMenuTrigger>Папка</ContextMenuTrigger>
                <StandardContextActions
                    nodeId="placement:standard:10"
                    kind="placement"
                    name="Папка"
                    refresh={() => {}}
                />
            </ContextMenu>
        </QueryClientProvider>,
    )
    fireEvent.contextMenu(screen.getByText('Папка'))
    await user.click(await screen.findByRole('menuitem', {name: 'Создать подпапку'}))
    expect(screen.getByRole('dialog', {name: 'Создать подпапку'})).toBeInTheDocument()
})

test('в папке открывается форма создания эталона и отмена не сохраняет данные', async () => {
    const user = userEvent.setup()
    render(
        <QueryClientProvider client={new QueryClient()}>
            <ContextMenu>
                <ContextMenuTrigger>Папка</ContextMenuTrigger>
                <StandardContextActions
                    nodeId="placement:standard:10"
                    kind="placement"
                    name="Папка"
                    refresh={() => {}}
                />
            </ContextMenu>
        </QueryClientProvider>,
    )
    fireEvent.contextMenu(screen.getByText('Папка'))
    await user.click(await screen.findByRole('menuitem', {name: 'Создать эталон'}))
    expect(await screen.findByRole('dialog', {name: 'Создать эталон'})).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('после явного отказа разрешает исправить ввод и создаёт эталон в папке вместе со свойствами', async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn<() => void>()
    const properties = {
        name: 'Насос 2(В)',
        isVertical: true,
        reportId: -1,
        unitid: 'PUMP2',
        maxInspectIntervalDays: 23,
        monitoring: true,
    }
    const request = vi
        .spyOn(diezApi, 'request')
        .mockRejectedValueOnce(new ApiResponseError('ETALON_PARENT_CATEGORY_NOT_FOUND'))
        .mockImplementation(async (args, parse) =>
            parse({
                ...etalonFixture({...properties, templateName: properties.name}),
                name: properties.name,
                databaseWritePerformed: args.method === apiMethods.createEmptyEtalon,
            }),
        )
    render(
        <QueryClientProvider client={new QueryClient()}>
            <ContextMenu>
                <ContextMenuTrigger>Папка</ContextMenuTrigger>
                <StandardContextActions
                    nodeId="placement:standard:10"
                    kind="placement"
                    name="Папка"
                    refresh={() => {}}
                    onCreate={onCreate}
                />
            </ContextMenu>
        </QueryClientProvider>,
    )
    fireEvent.contextMenu(screen.getByText('Папка'))
    await user.click(await screen.findByRole('menuitem', {name: 'Создать эталон'}))
    expect(screen.queryByLabelText('Эталон')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Название'), 'Насос 2')
    await user.click(screen.getByLabelText('Вертикальный агрегат'))
    expect(screen.getByLabelText('Название')).toHaveValue('Насос 2(В)')
    await user.clear(screen.getByLabelText('Идентификатор'))
    await user.type(screen.getByLabelText('Идентификатор'), 'PUMP')
    await user.click(screen.getByLabelText('Мониторинг'))
    const period = screen.getByLabelText(/Макс. период/)
    await user.clear(period)
    await user.type(period, '23')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('Папка эталонов не найдена')
    expect(screen.getByLabelText('Идентификатор')).toHaveValue('PUMP')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    await user.type(screen.getByLabelText('Идентификатор'), '2')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await vi.waitFor(() => expect(onCreate).toHaveBeenCalledOnce())
    expect(request.mock.calls.map(([r]) => r)).toEqual([
        {
            iface: apiIfaces.unit,
            method: apiMethods.createEmptyEtalon,
            data: {
                templateName: properties.name,
                parentCategoryId: 10,
                properties: {...properties, unitid: 'PUMP'},
            },
        },
        {
            iface: apiIfaces.unit,
            method: apiMethods.createEmptyEtalon,
            data: {templateName: properties.name, parentCategoryId: 10, properties},
        },
        {iface: apiIfaces.unit, method: apiMethods.getEtalon, data: {etalonId: 20}},
    ])
})

test.each([false, true])(
    'проверяет выбранный вал на ревизии эталона без записи (изменён блок %s)',
    async (edited) => {
        const user = userEvent.setup()
        const card = etalonFixture({masterShaftNo: 1}, 8)
        card.snapshot.availableMasterShafts = [1, 2].map((number) => ({
            number,
            blockId: 'Блок',
            id: String(number),
        }))
        card.snapshot.counts = {blocks: 1, shafts: 2, fulcrums: 0}
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
            args.method === apiMethods.getEtalon
                ? parse(card)
                : parse({
                      contractVersion: 1,
                      etalonId: 20,
                      revision: 8,
                      masterShaftNo: 2,
                      status: 'incomplete',
                      issues: [],
                      unchecked: ['Связи'],
                      validationComplete: false,
                  }),
        )
        renderEtalon(edited)
        await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
        expect(await screen.findByText('Валов: 2')).toBeVisible()
        await user.type(screen.getByLabelText('Название'), 'Насос (В)')
        await user.click(screen.getByRole('combobox', {name: 'Задающий вал'}))
        await user.click(screen.getByRole('option', {name: 'Вал 2'}))
        await user.click(screen.getByRole('button', {name: 'Проверка конфигурации'}))
        expect(await screen.findByText('Связи')).toBeVisible()
        await user.click(screen.getByRole('combobox', {name: 'Задающий вал'}))
        await user.click(screen.getByRole('option', {name: 'Вал 1'}))
        expect(screen.getByText('Связи')).toBeVisible()
        expect(request.mock.lastCall?.[0]).toMatchObject({
            method: apiMethods.validateEtalonConfiguration,
            data: {
                strict: true,
                etalonId: 20,
                expectedRevision: 8,
                masterShaftNo: 2,
                ...(edited && {unit: {name: 'Насос (В)', blocks: [{lowerBound: '15'}]}}),
            },
        })
        await user.keyboard('{Escape}')
        await user.click(screen.getByRole('button', {name: 'Выйти'}))
        expect(request).toHaveBeenCalledTimes(2)
    },
)
