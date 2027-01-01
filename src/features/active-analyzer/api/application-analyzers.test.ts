import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {getApplicationAnalyzers} from './application-analyzers'

afterEach(() => vi.restoreAllMocks())
const types = [
    {deviceTypeCode: 16, deviceType: 'FALCON', displayName: 'Falcon', runtimeModelId: 16},
    {deviceTypeCode: 18, deviceType: 'STD3300', displayName: 'STD-3300', runtimeModelId: 18},
    {deviceTypeCode: 21, deviceType: 'STD500', displayName: 'STD-500', runtimeModelId: 21},
    {deviceTypeCode: 22, deviceType: 'STD510', displayName: 'STD-510', runtimeModelId: null},
]
test('читает типы R3.7 без физической идентичности и сохраняет STD510 без runtime model', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse(types))
    const rows = await getApplicationAnalyzers()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({method: apiMethods.getDevices, data: {scope: 'types'}}),
        expect.any(Function),
    )
    expect(rows.map((r) => r.name)).toEqual(['Falcon', 'STD-3300', 'STD-500', 'STD-510'])
    expect(rows[3]).toMatchObject({
        id: 'type:22',
        deviceTypeCode: 22,
        deviceType: 'STD510',
        deviceKey: null,
        transport: null,
    })
    expect(rows[3]).not.toHaveProperty('modelId')
    expect(rows[0]).toMatchObject({id: 'type:16', modelId: 16})
})
test('не подменяет каталог физическими строками и отклоняет повтор типа', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse([{id: 21, name: 'STD-500 787'}]))
    await expect(getApplicationAnalyzers()).rejects.toThrow(/expected number/)
    request.mockImplementation(async (_, parse) => parse([types[0], types[0]]))
    await expect(getApplicationAnalyzers()).rejects.toThrow('Типы приборов повторяются')
})
