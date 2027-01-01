import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {std510PhysicalReception} from '../std510-physical-reception'

afterEach(() => vi.restoreAllMocks())

test('сохраняет контрольные суммы занятых слотов и число внемаршрутных точек', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: true,
            deviceType: 'STD510',
            blockReasons: [],
            deviceReport: {
                success: true,
                unroutedPointCount: 2,
                unroutedIdentitySha256: 'd'.repeat(64),
                routes: [
                    {
                        slot: 0,
                        used: true,
                        name: 'Насос',
                        measuredPoints: 3,
                        routeIdentitySha256: 'a'.repeat(64),
                    },
                    {
                        slot: 1,
                        used: false,
                        name: '',
                        measuredPoints: 0,
                        routeIdentitySha256: 'b'.repeat(64),
                    },
                ],
            },
        }),
    )
    const inventory = await std510PhysicalReception.inventory('hub-1')
    expect(inventory.unroutedPointCount).toBe(2)
    expect(inventory.unroutedIdentitySha256).toBe('d'.repeat(64))
    expect(inventory.routes).toEqual([
        {slot: 0, name: 'Насос', measuredPoints: 3, routeIdentitySha256: 'a'.repeat(64)},
    ])
})

test('передаёт выбранные слоты и выбор сигналов при чтении без записи', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: true,
            deviceType: 'STD510',
            blockReasons: [],
            deviceReport: {
                success: true,
                readOnly: true,
                persistencePerformed: false,
                snapshotSha256: 'c'.repeat(64),
                includeSignal: false,
            },
        }),
    )
    await std510PhysicalReception.capture(
        'hub-1',
        [{slot: 0, routeIdentitySha256: 'a'.repeat(64)}],
        'd'.repeat(64),
        false,
    )
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        method: apiMethods.portableDeviceAcquisitionRequest,
        data: {
            deviceType: 'STD510',
            hubUid: 'hub-1',
            persist: false,
            deviceRequest: {
                mode: 'physical-measurement-snapshot-readonly-v1',
                selectedRoutes: [
                    {nativeRouteNumber: 0, expectedRouteIdentitySha256: 'a'.repeat(64)},
                ],
                includeUnrouted: true,
                expectedUnroutedIdentitySha256: 'd'.repeat(64),
                includeSignal: false,
            },
        },
    })
})

test('не принимает неуспешный ответ каталога за пустой каталог', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: false,
            deviceType: 'STD510',
            blockReasons: ['Прибор недоступен'],
            deviceReport: null,
        }),
    )
    await expect(std510PhysicalReception.inventory('hub-1')).rejects.toThrow('Прибор недоступен')
})

test('не читает весь прибор при пустом выборе', async () => {
    const request = vi.spyOn(diezApi, 'request')
    await expect(std510PhysicalReception.capture('hub-1', [], null, true)).rejects.toThrow(
        'Выберите данные для приёма',
    )
    expect(request).not.toHaveBeenCalled()
})

test('отклоняет снимок, полученный с другой настройкой сигналов', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: true,
            deviceType: 'STD510',
            blockReasons: [],
            deviceReport: {
                success: true,
                readOnly: true,
                persistencePerformed: false,
                snapshotSha256: 'c'.repeat(64),
                includeSignal: true,
            },
        }),
    )
    await expect(
        std510PhysicalReception.capture('hub-1', [], 'd'.repeat(64), false),
    ).rejects.toThrow('Ответ не соответствует настройкам приёма')
})

test('собирает файл выбранного снимка из страниц', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
        parse({
            isSuccess: true,
            deviceType: 'STD510',
            blockReasons: [],
            deviceReport: {
                snapshotSha256: 'c'.repeat(64),
                fileName: 'result.std',
                byteCount: 3,
                pageCount: 1,
                pageIndex: 0,
                contentBase64: 'AQID',
                contentSha256: '039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81',
            },
        }),
    )
    const file = await std510PhysicalReception.exportFile('hub-1', 'c'.repeat(64))
    expect(file.fileName).toBe('result.std')
    expect(file.blob.size).toBe(3)
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        data: {
            deviceRequest: {
                mode: 'physical-measurement-std-page-v1',
                snapshotSha256: 'c'.repeat(64),
                pageIndex: 0,
            },
        },
    })
})
