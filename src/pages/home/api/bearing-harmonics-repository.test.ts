import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, diezApi} from '@/shared/api'

import {bearingHarmonics} from '../utils/bearing-harmonics'
import {getBearingHarmonicsConfiguration} from './bearing-harmonics-repository'

afterEach(() => vi.restoreAllMocks())

test('вычисляет частоты только для совместимых ID и кода модели при старой ссылке на опору', async () => {
    const bearing = {
        id: 'b',
        kind: 'rolling',
        fulcrumId: 'f',
        catalogItemId: '7',
        d_out_mm: 3,
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.iface === apiIfaces.hub)
            return parse({contractVersion: 1, uid: 8, fulcrums: [{fulcrumId: 'f', number: 3}]})
        if (command.iface === apiIfaces.unit)
            return parse([
                {
                    id: 8,
                    bearings: [
                        bearing,
                        {...bearing, id: 'x', catalogItemId: '1e2'},
                        {...bearing, id: 'same', ciid: ' M '},
                        {...bearing, id: 'other', ciid: 'OTHER'},
                        {...bearing, id: 'invalid', ciid: 123},
                    ],
                },
            ])
        return parse([{id: 7, ciid: 'M', path: 'Фирма_coef/модель'}])
    })
    const config = await getBearingHarmonicsConfiguration(8)
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({iface: apiIfaces.catalogItemBase, where: 'id IN (7)'}),
        expect.any(Function),
    )
    expect(bearingHarmonics(config, 3, 25)).toEqual([
        {bearingId: 'b', kind: 'outer', frequencyHz: 75},
        {bearingId: 'same', kind: 'outer', frequencyHz: 75},
    ])
})

test('читает текущие опоры, подшипники и записи каталога выбранного агрегата', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.iface === apiIfaces.hub)
            return parse({contractVersion: 1, uid: 1407, fulcrums: [{fulcrumId: 'f', number: 3}]})
        if (command.iface === apiIfaces.unit)
            return parse([
                {id: 1407, deleted_at: null, bearings: [{id: 'b', fulcrum: 'f', catalogItemId: 7}]},
            ])
        return parse([{id: 7, path: 'Россия/3636'}])
    })
    await expect(getBearingHarmonicsConfiguration(1407)).resolves.toEqual({
        fulcrums: [{fulcrumId: 'f', number: 3}],
        bearings: [{id: 'b', fulcrum: 'f', catalogItemId: 7}],
        catalog: [{id: 7, path: 'Россия/3636'}],
    })
    expect(request).toHaveBeenCalledTimes(3)
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({iface: apiIfaces.catalogItemBase, where: 'id IN (7)'}),
        expect.any(Function),
    )
})

test('не использует ответ по опорам другого агрегата', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) =>
        parse(
            command.iface === apiIfaces.hub
                ? {contractVersion: 1, uid: 1, fulcrums: []}
                : [{id: 1407, bearings: []}],
        ),
    )
    await expect(getBearingHarmonicsConfiguration(1407)).rejects.toThrow(
        'Некорректный ответ по опорам агрегата',
    )
})

test('сохраняет прочитанные опоры и подшипники при сбое каталога', async () => {
    const fulcrums = [{fulcrumId: 'f', number: 3}]
    const bearings = [{id: 'b', fulcrum: 'f', kind: 'slide', catalogItemId: 7}]
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.iface === apiIfaces.hub) return parse({contractVersion: 1, uid: 1407, fulcrums})
        if (command.iface === apiIfaces.unit) return parse([{id: 1407, bearings}])
        throw Error('Каталог недоступен')
    })
    await expect(getBearingHarmonicsConfiguration(1407)).resolves.toEqual({
        fulcrums,
        bearings,
        catalog: [],
        catalogUnavailable: true,
    })
})

test('отличает повреждённую топологию от пустой и сохраняет подшипники', async () => {
    const fulcrums = [{fulcrumId: 'f', number: 3}]
    const bearings = [{id: 'b', fulcrum: 'f', kind: 'slide'}]
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) =>
        parse(
            command.iface === apiIfaces.hub
                ? {contractVersion: 1, uid: 1407, fulcrums}
                : [{id: 1407, bearings, fulcrums: [], shafts: [], transmissions: '{'}],
        ),
    )
    await expect(getBearingHarmonicsConfiguration(1407)).resolves.toEqual({
        fulcrums,
        bearings,
        catalog: [],
        topologyUnavailable: true,
    })
})
