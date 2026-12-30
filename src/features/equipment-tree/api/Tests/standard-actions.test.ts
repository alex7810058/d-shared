import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {standardActions} from '../standard-actions'
import {etalonFixture} from './__fixtures__/etalon'

afterEach(() => vi.restoreAllMocks())

const nodeId = 'unit:standard:20'
const form = {
    name: 'Машина',
    unitid: 'ID',
    maxInspectIntervalDays: 34,
    monitoring: true,
    isVertical: false,
    masterShaftNo: 1,
    reportId: -1,
}
const properties = {name: 'Машина', unitid: 'ID', maxInspectIntervalDays: 34, monitoring: true}

test('ключ агрегата, старый составной ключ и слишком большой ID не открывают карточку R13', async () => {
    const request = vi.spyOn(diezApi, 'request')
    for (const key of ['unit:20', 'unit:standard:20:A', 'unit:standard:9007199254740992']) {
        await expect(standardActions.get(key)).rejects.toThrow('Некорректный идентификатор эталона')
    }
    expect(request).not.toHaveBeenCalled()
})

test('сохраняет только свойства машины с ревизией открытой карточки и проверяет повторным чтением', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.saveEtalon)
            return parse({
                ...etalonFixture(properties, 2),
                changed: true,
                databaseWritePerformed: true,
            })
        return parse(etalonFixture(properties, 2))
    })
    await standardActions.save(etalonFixture(), form)
    expect(request.mock.calls.map(([r]) => r)).toEqual([
        {
            iface: apiIfaces.unit,
            method: apiMethods.saveEtalon,
            data: {etalonId: 20, expectedRevision: 1, properties},
        },
        {iface: apiIfaces.unit, method: apiMethods.getEtalon, data: {etalonId: 20}},
    ])
})

test('две формы одной ревизии не перезаписывают друг друга', async () => {
    let row = etalonFixture()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getEtalon) return parse(row)
        if (row.revision !== 1) throw new ApiResponseError('ETALON_REVISION_CONFLICT')
        row = etalonFixture(properties, 2)
        return parse({...row, databaseWritePerformed: true, changed: true})
    })
    const [first, second] = await Promise.all([
        standardActions.get(nodeId),
        standardActions.get(nodeId),
    ])
    await standardActions.save(first, form)
    await expect(standardActions.save(second, {...form, name: 'Другая'})).rejects.toThrow(/измен/)
    expect(
        request.mock.calls.filter(([r]) => r.method === apiMethods.saveEtalon).map(([r]) => r.data),
    ).toMatchObject([{expectedRevision: 1}, {expectedRevision: 1}])
    expect(row.snapshot.properties.name).toBe('Машина')
})

test('после потери ответа сверяет свойства и ревизию, без повторного сохранения', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.saveEtalon) throw new Error('offline')
        return parse(etalonFixture(properties, 2))
    })
    await standardActions.save(etalonFixture(), form)
    expect(request.mock.calls.map(([r]) => r.method)).toEqual([
        apiMethods.saveEtalon,
        apiMethods.getEtalon,
    ])
})

test('не подтверждает сохранение при несовпадении повторно прочитанных данных', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.saveEtalon)
            return parse({
                ...etalonFixture(properties, 2),
                databaseWritePerformed: true,
                changed: true,
            })
        return parse(etalonFixture({}, 2))
    })
    await expect(standardActions.save(etalonFixture(), form)).rejects.toThrow(/подтвер/)
})

test('архивирует только выбранную запись R13 по ревизии из дерева', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_args, parse) =>
            parse({...etalonFixture({}, 4), archived: true, databaseWritePerformed: true}),
        )
    await standardActions.remove(nodeId, 3)
    expect(request.mock.calls.map(([r]) => r)).toEqual([
        {
            iface: apiIfaces.unit,
            method: apiMethods.archiveEtalon,
            data: {etalonId: 20, expectedRevision: 3},
        },
    ])
})
test('удаление папки помечает удалённой только её категорию', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === 'catalog') return parse([{id: 7, type: 'unit_template'}])
        if (args.method === 'getList') return parse([{id: 10, catalog_id: 7, name: 'Папка'}])
        return parse(args.data)
    })
    await standardActions.removeCategory('10')
    expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
        iface: 'catalog_category',
        method: 'update',
        data: {id: 10, deleted_at: expect.any(String)},
    })
})

test('создаёт подпапку внутри выбранной категории каталога эталонов', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === 'catalog') return parse([{id: 7, type: 'unit_template'}])
        if (args.method === 'getList') return parse([{id: 10, catalog_id: 7, name: 'Родитель'}])
        return parse({id: 11, ...(args.data as object)})
    })
    const creating = standardActions.createCategory('10', 'Дочерняя')
    expect(request.mock.calls.map(([r]) => r.iface)).toEqual([
        apiIfaces.catalog,
        apiIfaces.catalogCategory,
    ])
    await creating
    expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
        iface: 'catalog_category',
        method: 'create',
        data: {catalog_id: 7, parent_id: 10, name: 'Дочерняя'},
    })
})

test('создаёт корневую папку в каталоге эталонов', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === 'catalog') return parse([{id: 7, type: 'unit_template'}])
        return parse({id: 11, ...(args.data as object)})
    })
    await standardActions.createCategory(null, 'Новая папка')
    expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
        iface: 'catalog_category',
        method: 'create',
        data: {catalog_id: 7, parent_id: null, name: 'Новая папка'},
    })
})
const createProperties = {name: 'Насос', unitid: 'ID', maxInspectIntervalDays: 34, monitoring: true}
const created = {...etalonFixture(createProperties), parentCategoryId: null}

test.each([null, 10])(
    'создаёт в папке %s одной записью и возвращает перечитанную ревизию 1',
    async (parentCategoryId) => {
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
            parse({
                ...created,
                parentCategoryId,
                databaseWritePerformed: args.method === apiMethods.createEmptyEtalon,
            }),
        )
        expect(
            await standardActions.create(
                parentCategoryId === null ? null : String(parentCategoryId),
                {...form, name: 'Насос'},
            ),
        ).toEqual({...created, parentCategoryId})
        expect(request.mock.calls.map(([r]) => r)).toEqual([
            {
                iface: apiIfaces.unit,
                method: apiMethods.createEmptyEtalon,
                data: {templateName: 'Насос', parentCategoryId, properties: createProperties},
            },
            {iface: apiIfaces.unit, method: apiMethods.getEtalon, data: {etalonId: 20}},
        ])
    },
)
test.each([
    {etalonId: 21},
    {revision: 2},
    {parentCategoryId: 11},
    {name: 'Другое имя'},
    ...[
        {unitid: ''},
        {maxInspectIntervalDays: 100},
        {monitoring: false},
        {templateName: 'Иная связь'},
    ].map((p) => ({snapshot: etalonFixture({...createProperties, ...p}).snapshot})),
])(
    'не подтверждает создание при расхождении повторно прочитанной карточки №%#',
    async (difference) => {
        const request = vi
            .spyOn(diezApi, 'request')
            .mockImplementation(async (args, parse) =>
                parse(
                    args.method === apiMethods.createEmptyEtalon
                        ? {...created, databaseWritePerformed: true}
                        : {...created, ...difference},
                ),
            )
        await expect(standardActions.create(null, {...form, name: 'Насос'})).rejects.toThrow(
            'Не удалось подтвердить создание',
        )
        expect(request.mock.calls.map(([r]) => r.method)).toEqual([
            apiMethods.createEmptyEtalon,
            apiMethods.getEtalon,
        ])
    },
)

test('не отправляет запрос создания с некорректным ID папки', async () => {
    const request = vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('Лишний запрос'))
    await expect(standardActions.create('0', form)).rejects.toThrow(
        'Некорректный идентификатор записи',
    )
    expect(request).not.toHaveBeenCalled()
})

test('объясняет, что для создания нужно выбрать другое название эталона', async () => {
    vi.spyOn(diezApi, 'request').mockRejectedValue(
        new ApiResponseError('ETALON_R15_DUPLICATE_TEMPLATE_NAME: 20'),
    )
    await expect(standardActions.create(null, form)).rejects.toThrow(
        'Эталон с таким названием уже существует. Введите другое название.',
    )
})
