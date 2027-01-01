import {QueryClient} from '@tanstack/react-query'
import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {catalogQueries} from './catalog-queries'
import {catalogsRepository} from './catalogs-repository'

afterEach(() => vi.restoreAllMocks())

test('запрашивает только выбранные каталоги, не делая запрос при пустом списке', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_args, parse) => parse([]))
    await expect(catalogsRepository.getItemsByCatalogs([])).resolves.toEqual([])
    expect(request).not.toHaveBeenCalled()
    await catalogsRepository.getItemsByCatalogs([9, 8, 9])
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({iface: 'catalog_item', where: 'catalog_id IN (8,9)'}),
        expect.any(Function),
    )
    expect(() => catalogsRepository.getItemsByCatalogs([NaN])).toThrow(
        'Некорректный идентификатор каталога',
    )
})

test('запрашивает плоские записи только указанного каталога', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_args, parse) => parse([]))
    await catalogsRepository.getItemBases(8)
    expect(request).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({iface: 'catalog_item_base', where: 'catalog_id = 8'}),
        expect.any(Function),
    )
    expect(() => catalogsRepository.getItemBases(NaN)).toThrow(
        'Некорректный идентификатор каталога',
    )
})

test('обновляет выборку после смены номера каталога и переиспользует её при перестановке', async () => {
    vi.useFakeTimers()
    const client = new QueryClient({
        defaultOptions: {queries: {staleTime: Infinity, gcTime: 300_000}},
    })
    const base = {name: null, cid: null, description: null, is_editable_by_user: false}
    const parameters = {...base, type: 'diag_param' as const, id: 3}
    const repairs = {...base, type: 'repair_task' as const, id: 4}
    const read = vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([])
    try {
        await client.fetchQuery(catalogQueries.items([parameters, repairs]))
        await vi.advanceTimersByTimeAsync(300_001)
        await client.fetchQuery(catalogQueries.items([repairs, parameters]))
        await client.fetchQuery(catalogQueries.items([{...parameters, id: 7}, repairs]))
        expect(read).toHaveBeenCalledTimes(2)
        expect(read).toHaveBeenLastCalledWith(expect.arrayContaining([4, 7]))
    } finally {
        client.clear()
        vi.useRealTimers()
    }
})
