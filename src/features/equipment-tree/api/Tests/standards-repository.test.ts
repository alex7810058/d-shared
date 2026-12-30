import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {standardsRepository} from '../standards-repository'

afterEach(() => vi.restoreAllMocks())
const categories = [{id: 10, catalog_id: 7, parent_id: 1, name: 'Папка'}]
const summary = {
    contractVersion: 1,
    etalonId: 20,
    revision: 2,
    name: 'Эталон',
    archived: false,
    parentCategoryId: 10,
    databaseWritePerformed: false,
}
const list = (items: unknown[]) => ({contractVersion: 1, databaseWritePerformed: false, items})

test('читает папки отдельно от каталога R13, не запрашивает catalog_item', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.iface === apiIfaces.catalog) return parse([{id: 7, type: 'unit_template'}])
        if (request.iface === apiIfaces.catalogCategory) return parse(categories)
        return parse(list([summary]))
    })
    const result = await standardsRepository.getRecords()
    expect(result.records).toHaveLength(2)
    expect(result.partial).toBe(false)
    expect(result.records[1]).toMatchObject({
        id: 'unit:standard:20',
        name: '20 - Эталон',
        revision: 2,
        parentId: 'placement:standard:10',
    })
    expect(request.mock.calls.map(([r]) => [r.iface, r.method])).toEqual(
        expect.arrayContaining([
            [apiIfaces.catalog, apiMethods.getList],
            [apiIfaces.catalogCategory, apiMethods.getList],
            [apiIfaces.unit, apiMethods.listEtalons],
        ]),
    )
    expect(request).toHaveBeenCalledTimes(3)
    expect(request.mock.calls.find(([r]) => r.iface === apiIfaces.catalogCategory)?.[0].where).toBe(
        'catalog_id = 7',
    )
})
test('не отправляет фильтр с некорректным ID каталога', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (args, parse) =>
            parse(
                args.iface === apiIfaces.catalog
                    ? [{id: '7 OR 1=1', type: 'unit_template'}]
                    : list([]),
            ),
        )
    await expect(standardsRepository.getRecords()).rejects.toThrow(/идентификатор каталога/)
    expect(request.mock.calls.some(([r]) => r.where)).toBe(false)
})
test('без каталога папок возвращает эталоны в корне', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse(args.iface === apiIfaces.catalog ? [] : list([{...summary, parentCategoryId: null}])),
    )
    const result = await standardsRepository.getRecords()
    expect(result.partial).toBe(false)
    expect(result.records).toMatchObject([{id: 'unit:standard:20', parentId: null}])
})
test('при отказе R13 сохраняет папки и отмечает неполную загрузку', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.catalog) return parse([{id: 7, type: 'unit_template'}])
        if (args.iface === apiIfaces.catalogCategory) return parse(categories)
        throw new Error('offline')
    })
    const result = await standardsRepository.getRecords()
    expect(result.records).toHaveLength(1)
    expect(result.partial).toBe(true)
})
test('при отказе R13 без папок сообщает об ошибке загрузки', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.catalog) return parse([])
        throw new Error('offline')
    })
    await expect(standardsRepository.getRecords()).rejects.toThrow('offline')
})
