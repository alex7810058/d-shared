import {render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {apiIfaces, apiMethods, ApiResponseError, diezApi, queryClient} from '@/shared/api'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {loadStandardDraft, type StandardEditor} from '../api/standard-draft'
import {AggregateEditor} from '../ui/AggregateEditor'
import {bearingModel, bearingModelKeys} from '../utils/bearing-model'
import {editorTransport} from './fixtures/etalon-editor'

test('при совпадении кодов выбирает только по ID и не угадывает модель по имени', () => {
    const item = {
        id: 10,
        name: '6205',
        catalog_id: 1,
        ciid: 'M',
        catalog_category_id: null,
        parent_id: null,
        path: null,
        order_index: 0,
        deleted_at: null,
        details: {kind: 'rolling'},
    }
    const catalog = {catalogs: [], items: [item, {...item, id: 11}]}
    expect(bearingModel({ciid: 'M', name: '6205'}, catalog)).toBeUndefined()
    expect(bearingModel({catalogItemId: '10', ciid: 'M'}, catalog)).toBeUndefined()
    expect(bearingModel({catalogItemId: '10'}, catalog)).toEqual(item)
    expect(bearingModel({catalogItemId: '1e1'}, catalog)).toBeUndefined()
    expect(bearingModel({catalogItemId: '10', ciid: 23}, catalog)).toBeUndefined()
    expect(bearingModelKeys(item, catalog)).toEqual({catalogItemId: 10})
})

const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    routers.splice(0).forEach((router) => router.dispose())
})

function makeUnit(count: number) {
    const bearing = (id: string, fulcrum: string) => ({id, fulcrum, name: id, kind: 'rolling'})
    return {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [{id: 'b', name: 'Блок', first_shaft: '1', first_fulcrum: '1'}],
        shafts: [{id: 's', block: 'b', number: '1'}],
        fulcrums: [
            {id: 'f1', shaft: 's', number: '1'},
            {id: 'f2', shaft: 's', number: '2'},
        ],
        transmissions: [],
        bearings: [
            ...Array.from({length: count}, (_, i) => bearing('Подшипник ' + i, 'f1')),
            bearing('Другая опора', 'f2'),
        ],
    }
}

async function setup(unit: AggregateDraft, standard?: StandardEditor) {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const router = createMemoryRouter([
        {path: '/', element: <AggregateEditor original={unit} standard={standard} />},
    ])
    routers.push(router)
    const {unmount} = render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    for (const card of screen.queryAllByRole('button', {name: /Редактировать опору/}))
        await user.click(card)
    for (const section of screen.queryAllByRole('button', {name: 'Подшипники', expanded: false}))
        await user.click(section)
    return {user, unmount}
}

test.each([0, 1, 2, 3])(
    'показывает только назначенные подшипники при количестве %i на первой опоре',
    async (count) => {
        await setup(makeUnit(count))
        expect(screen.queryByRole('button', {name: 'Выбрать подшипник'})).not.toBeInTheDocument()
        expect(screen.queryAllByText('Нет подшипников')).toHaveLength(count === 0 ? 1 : 0)
        expect(screen.getAllByRole('button', {name: 'Добавить подшипник'})).toHaveLength(2)
        for (let i = 0; i < count; i++)
            expect(screen.getByRole('button', {name: 'Подшипник ' + i})).toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Другая опора'})).toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    },
)

test('при конфликте ссылок сообщает о подшипнике и не приписывает его одной из опор', async () => {
    const unit = makeUnit(1)
    vi.spyOn(toast, 'error').mockReturnValue('error')
    await setup({...unit, bearings: [{...unit.bearings[0], fulcrumId: 'f2'}]})
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Подшипник 0.+разные опоры/))
    expect(screen.queryByRole('button', {name: 'Подшипник 0'})).toBeNull()
})

test('после удаления подшипника сохраняет остальные без пустых строк', async () => {
    const {user} = await setup(makeUnit(2))
    await user.click(screen.getByRole('button', {name: 'Удалить Подшипник 0'}))
    const dialog = screen.getByRole('dialog', {name: 'Удаление подшипника'})
    const title = within(dialog).getByText('Удаление подшипника')
    expect(title.parentElement).toBe(dialog)
    expect(dialog.querySelector('[data-slot=scroll-area]')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', {name: 'Удалить'}))
    expect(screen.queryByRole('button', {name: 'Подшипник 0'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Подшипник 1'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Выбрать подшипник'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    const point = within(screen.getByRole('region', {name: 'опоры f1'}))
    await user.click(point.getByRole('button', {name: 'Редактировать опору f1'}))
    await user.click(point.getByRole('button', {name: 'Подшипники'}))
    for (const name of ['Подшипник 0', 'Подшипник 1'])
        expect(point.getByRole('button', {name})).toBeVisible()
    expect(point.queryByRole('button', {name: 'Другая опора'})).toBeNull()
})

test('окно подшипника не показывает пояснение про черновик', async () => {
    const {user} = await setup(makeUnit(0))
    await user.click(screen.getAllByRole('button', {name: 'Добавить подшипник'})[0]!)
    const dialog = screen.getByRole('dialog', {name: 'Управление подшипниками'})
    expect(within(dialog).queryByText(/общему черновику агрегата/)).not.toBeInTheDocument()
})

function mockBearingApi(
    unit: Omit<ReturnType<typeof makeUnit>, 'bearings'> & {bearings: unknown[]},
    beforeUpdate?: (data: unknown) => void,
) {
    let writes = 0
    const item = {
        catalog_id: 1,
        catalog_category_id: null,
        parent_id: null,
        path: null,
        ciid: null,
        order_index: 0,
        deleted_at: null,
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.catalog)
            return parse([
                {
                    id: 1,
                    type: 'bearing',
                    name: 'Подшипники',
                    cid: 'BR',
                    description: null,
                    is_editable_by_user: false,
                },
            ])
        if (args.iface === apiIfaces.catalogItem)
            return parse([
                {
                    ...item,
                    id: 9,
                    name: '6205',
                    details: {kind: 'rolling', d_in_mm: 25, fulcrumId: 'f2', fulcrum: 'f2'},
                },
                {
                    ...item,
                    id: 10,
                    name: 'SLIDE',
                    ciid: 'S10',
                    path: 'Завод/Модели',
                    details: {kind: 'slide', d_shaft_mm: 30},
                },
            ])
        if (args.iface === apiIfaces.unit && args.method === apiMethods.getList)
            return parse([structuredClone(unit)])
        if (args.method === apiMethods.prepareAggregateFulcrums)
            return parse({
                contractVersion: 1,
                uid: unit.id,
                fulcrumCount: unit.fulcrums.length,
                fulcrums: unit.fulcrums.map((f) => ({
                    fulcrumId: f.id,
                    blockId: 'b',
                    number: Number(f.number),
                })),
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: unit,
            })
        if (args.iface === apiIfaces.unit && args.method === apiMethods.update) {
            beforeUpdate?.(args.data)
            unit.bearings = JSON.parse(String((args.data as Record<string, unknown>).bearings))
            writes++
            return parse({id: unit.id})
        }
        return parse([])
    })

    return {request, writes: () => writes}
}

test('после повторного открытия видны только сохранённые назначения подшипников', async () => {
    const unit = makeUnit(0)
    const neighbor = structuredClone(unit.bearings[0])
    const {writes: writeCount} = mockBearingApi(unit)
    const open = async () =>
        setup(aggregateDraftApi.parse(await aggregateDraftApi.read(unit.id), unit.id))
    let editor = await open()
    const click = async (name: string) => editor.user.click(screen.getByRole('button', {name}))
    const saveAndReopen = async (expected: number) => {
        await click('Сохранить')
        await waitFor(() => expect(writeCount()).toBe(expected))
        await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
        editor.unmount()
        queryClient.clear()
        editor = await open()
        expect(screen.getByRole('button', {name: 'Другая опора'})).toBeVisible()
        expect(unit.bearings).toContainEqual(neighbor)
    }

    await editor.user.click(screen.getAllByRole('button', {name: 'Добавить подшипник'})[0]!)
    await editor.user.click(await screen.findByRole('combobox', {name: 'Название подшипника'}))
    await editor.user.click(await screen.findByRole('option', {name: /6205/}))
    await click('Применить')
    await saveAndReopen(1)
    const assigned = unit.bearings.find((row) => row.fulcrum === 'f1')
    expect(assigned).toMatchObject({
        id: expect.any(String),
        catalogItemId: 9,
        d_in_mm: 25,
        rawTargetNo: 0,
    })

    const chooseAnalog = async () => {
        await click('6205')
        await editor.user.click(screen.getByRole('tab', {name: 'Аналоги'}))
        await editor.user.click(screen.getByRole('tab', {name: 'Скольжения'}))
        await editor.user.click(await screen.findByRole('button', {name: /SLIDE/}))
    }
    await chooseAnalog()
    await editor.user.click(screen.getByText('Закрыть', {selector: 'button'}))
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await chooseAnalog()
    await click('Применить')
    await saveAndReopen(2)
    const replaced = unit.bearings.find((row) => row.fulcrum === 'f1')
    expect(replaced).toMatchObject({
        id: assigned?.id,
        rawTargetNo: 0,
        catalogItemId: 10,
        cid: 'BR',
        ciid: 'S10',
        d_shaft_mm: 30,
    })
    expect(replaced).not.toHaveProperty('d_in_mm')

    await click('Удалить SLIDE')
    await click('Отмена удаления')
    await click('Удалить SLIDE')
    await click('Удалить')
    await click('Отмена')
    expect(writeCount()).toBe(2)
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    editor.unmount()
    editor = await open()
    await click('Удалить SLIDE')
    await click('Удалить')
    await saveAndReopen(3)
    expect(unit.bearings).toEqual([neighbor])
    expect(screen.getByText('Нет подшипников')).toBeVisible()
})

test('открывает модель по старым кодам и сохраняет опору без повторного выбора модели', async () => {
    const unit = makeUnit(1)
    const legacy = {id: 'p1', name: 'Модель опоры', kind: 'slide', cid: 'BR', ciid: 'S10'}
    const stored = {...unit, bearings: [{...legacy, fulcrumId: 'f1'}]}
    const {writes} = mockBearingApi(stored)
    const {user} = await setup(structuredClone(stored))
    await user.click(screen.getByRole('button', {name: legacy.name}))
    const dialog = screen.getByRole('dialog', {name: 'Управление подшипниками'})
    expect(await within(dialog).findByText('Завод')).toBeVisible()
    await user.click(within(dialog).getByRole('button', {name: 'Применить'}))
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(writes()).toBe(1))
    expect(stored.bearings).toEqual([{...legacy, fulcrum: 'f1', isNew: false}])
})

test('после отказа API повторная замена одного подшипника сохраняет соседние и назначение дефекта', async () => {
    const unit = {
        ...makeUnit(2),
        possible_defects: [
            {
                id: 'd',
                block: 'b',
                name: 'Износ',
                diag_state_id: 10,
                fulcrums: ['f1'],
                is_active: true,
            },
        ],
    }
    Object.assign(unit.bearings[1]!, {
        sourceBearingId: 276,
        referenceCatalogSha256: 'old',
        sourceName: 'старое имя',
        type_id: 40,
        journal_pad_cnt: 2,
        userDefined: true,
        cid: 'old',
        ciid: 'old-42',
        catalogItemId: 42,
        fulcrumId: 'f1',
    })
    const initial = structuredClone(unit.bearings)
    const update = vi.fn<(data: unknown) => void>().mockImplementationOnce(() => {
        throw new ApiResponseError('Запись временно недоступна')
    })
    const error = vi.spyOn(toast, 'error').mockReturnValue('test')
    const {writes} = mockBearingApi(unit, update)
    const {user, unmount} = await setup(structuredClone(unit))
    await user.click(screen.getByRole('button', {name: 'Подшипник 1'}))
    await user.click(await screen.findByRole('combobox', {name: 'Название подшипника'}))
    await user.click(await screen.findByRole('option', {name: /6205/}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    const save = screen.getByRole('button', {name: 'Сохранить'})
    await user.click(save)
    await waitFor(() => expect(error).toHaveBeenCalledWith('Запись временно недоступна'))
    expect(writes()).toBe(0)
    expect(unit.bearings).toEqual(initial)
    expect(screen.getByRole('button', {name: '6205'})).toBeVisible()
    expect(save).toBeEnabled()

    await user.click(save)
    await waitFor(() => expect(writes()).toBe(1))
    await waitFor(() => expect(save).toBeDisabled())
    expect(update).toHaveBeenCalledTimes(2)
    expect(update.mock.calls[1]?.[0]).toEqual(update.mock.calls[0]?.[0])
    expect(update.mock.calls[1]?.[0]).not.toHaveProperty('possible_defects')
    for (const key of [
        'sourceBearingId',
        'referenceCatalogSha256',
        'sourceName',
        'type_id',
        'journal_pad_cnt',
        'userDefined',
    ])
        expect(unit.bearings[1]).not.toHaveProperty(key)
    expect(unit.bearings[1]).not.toHaveProperty('ciid')
    expect(unit.bearings[1]).not.toHaveProperty('cid')
    expect(unit.bearings[1]).not.toHaveProperty('fulcrumId')
    expect(unit.bearings).toEqual([
        initial[0],
        expect.objectContaining({id: 'Подшипник 1', fulcrum: 'f1', catalogItemId: 9, name: '6205'}),
        initial[2],
    ])
    unmount()
    queryClient.clear()
    const stored = aggregateDraftApi.parse(await aggregateDraftApi.read(unit.id), unit.id)
    const reopened = await setup(stored)
    for (const name of ['Подшипник 0', '6205', 'Другая опора'])
        expect(screen.getByRole('button', {name})).toBeVisible()
    await reopened.user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await reopened.user.click(screen.getByRole('button', {name: 'Износ'}))
    expect(screen.getByRole('checkbox', {name: 'Опора 1'})).toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'Опора 2'})).not.toBeChecked()
})

const catalogRow = {
    catalog_id: 2,
    catalog_category_id: null,
    parent_id: 34,
    path: 'Россия/Скольжения',
    ciid: null,
    order_index: 0,
    deleted_at: null,
}
const slide = {
    kind: 'slide',
    journal_pad_cnt: '2',
    d_shaft_mm: '0',
    thrust_pad_cnt: '0',
    axial_clearance_mm: '0',
}
const models = [
    {...catalogRow, id: 14986, name: 'ОП2', details: {...slide, radial_clearance_mm: '0'}},
    {...catalogRow, id: 14661, name: 'ОП2', details: {...slide, radial_clearance_mm: '200'}},
    {
        ...catalogRow,
        id: 38435,
        name: 'ОП2 (радиальный зазор 200 мкм)',
        details: {...slide, radial_clearance_mm: '200', sourceName: 'ОП2'},
    },
    {
        ...catalogRow,
        id: 14662,
        name: '3636',
        path: 'Россия/Качения',
        details: {
            kind: 'rolling',
            type_id: '28',
            d_in_mm: '180',
            d_out_mm: '380',
            d_roller_mm: '50',
            rollers_cnt: '15',
            contact_angle_deg: '14',
            fulcrum: 'f2',
            sourceBearingId: 927,
        },
    },
]

test.each(['R13', 'агрегат'])(
    '%s сохраняет разные ОП2 и заменяет только выбранную модель на 3636',
    async (storage) => {
        const standard = storage === 'R13'
        const unit = {...makeUnit(0), bearings: []}

        const etalon = standard ? editorTransport() : undefined
        if (etalon) etalon.card.snapshot.configuration.bearings = []
        const request = etalon?.request ?? mockBearingApi(unit).request
        const transport = request.getMockImplementation()!
        request.mockImplementation(async (args, parse) => {
            if (args.iface === apiIfaces.catalog)
                return parse([
                    {
                        id: 2,
                        type: 'bearing',
                        name: 'Подшипники',
                        cid: 'BR',
                        description: null,
                        is_editable_by_user: false,
                    },
                ])
            if (args.iface === apiIfaces.catalogItem) return parse(models)
            if (args.iface === apiIfaces.catalogCategory) return parse([])

            return transport(args, parse)
        })
        const nodeId = 'unit:standard:20'
        async function open() {
            if (!standard)
                return setup(
                    aggregateDraftApi.parse(await aggregateDraftApi.read(unit.id), unit.id),
                )
            const loaded = await loadStandardDraft(nodeId)
            return setup(loaded.draft, {nodeId, details: loaded.details, images: loaded.images})
        }
        let editor = await open()
        const click = async (name: string | RegExp) =>
            editor.user.click(await screen.findByRole('button', {name}))
        async function saveAndOpen() {
            await click('Сохранить')
            await waitFor(() =>
                expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled(),
            )
            editor.unmount()
            queryClient.clear()
            editor = await open()
            const data = request.mock.calls.findLast(
                ([args]) => args.method === (standard ? apiMethods.saveEtalon : apiMethods.update),
            )?.[0].data as {configuration: {bearings: Record<string, unknown>[]}; bearings: string}
            return standard
                ? data.configuration.bearings
                : (JSON.parse(data.bearings) as Record<string, unknown>[])
        }
        const add = async (name: RegExp) => {
            await editor.user.click(screen.getAllByRole('button', {name: 'Добавить подшипник'})[0]!)
            await editor.user.click(screen.getByRole('tab', {name: 'Аналоги'}))
            await editor.user.click(screen.getByRole('tab', {name: 'Скольжения'}))
            await click(name)
            await click('Применить')
        }
        const unknown = /^ОП2.*неизвестен.*14986/
        const known = /^ОП2.*200 мкм.*38435/
        await add(unknown)
        await add(known)
        const first = await saveAndOpen()
        expect(first).toMatchObject([
            {fulcrum: 'f1', catalogItemId: 14986, radial_clearance_mm: 0, rawTargetNo: 0},
            {fulcrum: 'f1', catalogItemId: 38435, radial_clearance_mm: 200, rawTargetNo: 1},
        ])
        await click(unknown)
        await editor.user.click(screen.getByRole('tab', {name: 'Аналоги'}))
        await click('3636')
        await editor.user.click(screen.getByText('Закрыть', {selector: 'button'}))
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        await click(unknown)
        await editor.user.click(screen.getByRole('combobox', {name: 'Тип подшипника'}))
        await editor.user.click(screen.getByRole('option', {name: 'Качения'}))
        await editor.user.click(screen.getByRole('combobox', {name: 'Название подшипника'}))
        await editor.user.click(await screen.findByRole('option', {name: /3636/}))
        await click('Применить')
        const second = await saveAndOpen()
        expect(second[0]).toMatchObject({
            id: first[0]?.id,
            rawTargetNo: 0,
            fulcrum: 'f1',
            catalogItemId: 14662,
            rollers_cnt: 15,
            kind: 'rolling',
        })
        for (const key of [
            'radial_clearance_mm',
            'journal_pad_cnt',
            'sourceBearingId',
            'fulcrumId',
            'ciid',
            'cid',
        ])
            expect(second[0]).not.toHaveProperty(key)
        expect(second[1]).toEqual(first[1])
        expect(screen.getByRole('button', {name: '3636'})).toBeVisible()
        expect(screen.getByRole('button', {name: known})).toBeVisible()
        await click('Удалить 3636')
        await click('Удалить')
        expect(await saveAndOpen()).toEqual([{...first[1], rawTargetNo: 0}])
    },
    20000,
)

test('различает подшипники качения с одной маркировкой на одной опоре', async () => {
    const unit = makeUnit(2)
    Object.assign(unit.bearings[0]!, {catalogItemId: 31, name: '6205'})
    Object.assign(unit.bearings[1]!, {catalogItemId: 32, name: '6205'})
    await setup(unit)
    expect(screen.getByRole('button', {name: '6205 · №31'})).toBeVisible()
    expect(screen.getByRole('button', {name: '6205 · №32'})).toBeVisible()
})

test('не требует расчётных частот для сохранения неполной карточки и не переносит значения старой модели', async () => {
    const unit = makeUnit(1)
    Object.assign(unit.bearings[0]!, {catalogItemId: 12, d_roller_mm: 20, rollers_cnt: 8})
    const {writes, request} = mockBearingApi(unit)
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) =>
        args.iface === apiIfaces.catalogItem
            ? Promise.resolve(
                  parse([
                      {
                          ...catalogRow,
                          id: 55,
                          catalog_id: 1,
                          name: '0000',
                          details: {kind: 'rolling', d_roller_mm: '0', rollers_cnt: '0'},
                      },
                  ]),
              )
            : transport(args, parse),
    )
    const {user} = await setup(structuredClone(unit))
    await user.click(screen.getByRole('button', {name: 'Подшипник 0'}))
    await user.click(await screen.findByRole('combobox', {name: 'Название подшипника'}))
    await user.click(await screen.findByRole('option', {name: /0000/}))
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(writes()).toBe(1))
    expect(unit.bearings[0]).toMatchObject({
        catalogItemId: 55,
        fulcrum: 'f1',
        name: '0000',
        d_roller_mm: 0,
        rollers_cnt: 0,
    })
})
