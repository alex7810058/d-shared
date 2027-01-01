import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {getRegisteredAnalyzers, identifyAnalyzerFamily} from './analyzer-registry'

afterEach(() => vi.restoreAllMocks())

test('определяет модель реального прибора по серверному model_id без добавления записей из каталога', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.iface === apiIfaces.hub && command.method === apiMethods.getDevices)
            return parse([
                {
                    id: 34,
                    name: 'Falcon заглушка',
                    model_id: 11,
                    physical_model: null,
                    device_type: null,
                },
                {id: 40, name: 'СТД-510 тест', model_id: 77},
            ])
        if (command.iface === apiIfaces.deviceModel && command.method === apiMethods.getList)
            return parse([
                {id: 11, name: 'Falcon'},
                {id: 77, name: 'STD510'},
                {id: 21, name: 'STD500'},
            ])
        throw new Error('Неожиданный запрос')
    })
    expect(await getRegisteredAnalyzers()).toEqual([
        expect.objectContaining({id: '34', name: 'Falcon заглушка', model: 'Falcon', modelId: 11}),
        expect.objectContaining({id: '40', name: 'СТД-510 тест', model: 'STD510', modelId: 77}),
    ])
})

test('сохраняет явную модель прибора и не запрашивает ненужный каталог', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse([
            {
                id: 38,
                name: 'STD-500 787',
                model_id: 21,
                physical_model: 'STD-500',
                device_type: 'STD500',
            },
        ]),
    )
    expect(await getRegisteredAnalyzers()).toEqual([
        expect.objectContaining({model: 'STD-500', family: 'STD500', modelId: 21}),
    ])
    expect(request).toHaveBeenCalledTimes(1)
})

test.each([
    ['STD500', 'STD500'],
    ['STD3300', 'STD3300'],
    ['СТД-3300', 'STD3300'],
    ['СТД-510', null],
    ['unknown', null],
])('распознаёт контракт %s без объявления доступности обмена', (name, expected) => {
    expect(identifyAnalyzerFamily(name)).toBe(expected)
})
