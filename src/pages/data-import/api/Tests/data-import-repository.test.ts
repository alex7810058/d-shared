import {beforeEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, type diezApi} from '@/shared/api'

import {dataImportRepository} from '../data-import-repository'

const request = vi.hoisted(() => vi.fn<typeof diezApi.request>())
vi.mock('@/shared/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/shared/api')>()),
    diezApi: {request},
}))
const device = {
    id: 4,
    name: 'Прибор 500',
    physical_model: 'СТД-500',
    device_type: 'STD500',
    device_key: 'std500:4',
    transport: 'USB',
    model_id: 2,
}

function respond(data: unknown) {
    request.mockImplementation(async (_command, parse) => parse(data))
}

beforeEach(() => {
    request.mockReset()
})

test('читает серверную модель и физическую идентичность без признака подключения', async () => {
    respond([device])
    expect(await dataImportRepository.getDevices()).toEqual([
        {
            id: '4',
            modelId: 2,
            name: 'Прибор 500',
            model: 'СТД-500',
            deviceType: 'STD500',
            family: 'STD500',
            deviceKey: 'std500:4',
            transport: 'USB',
        },
    ])
    expect(request).toHaveBeenCalledWith(
        {iface: 'hub', method: 'getDevices', data: {scope: 'physical'}},
        expect.any(Function),
    )
})

test('отклоняет повреждённый реестр и дубли идентичности', async () => {
    respond([{...device, id: null}])
    await expect(dataImportRepository.getDevices()).rejects.toThrow(/Некорректное количество/)
    respond([device, device])
    await expect(dataImportRepository.getDevices()).rejects.toThrow(/Идентификаторы повторяются/)
})

test('допускает отсутствующие необязательные сведения о модели и транспорте', async () => {
    respond([{id: 4, name: 'Без модели'}])
    expect(await dataImportRepository.getDevices()).toEqual([
        {
            id: '4',
            name: 'Без модели',
            model: 'Модель не указана',
            deviceType: null,
            family: null,
            deviceKey: null,
            transport: null,
        },
    ])
})

test('читает только маршрут выбранного агрегата с контрактом v5', async () => {
    respond([
        {
            id: 8,
            uid: 12,
            name: 'Основной',
            routeTypeId: 1,
            routeContractVersion: 5,
            items: [{id: 81, enabled: true}],
        },
    ])
    expect(await dataImportRepository.getRoutes(12)).toEqual([
        {
            id: 8,
            uid: 12,
            name: 'Основной',
            routeTypeId: 1,
            functionCount: 1,
        },
    ])
    expect(request).toHaveBeenCalledWith(
        {iface: 'diaes', method: 'getMeasureRoutes', data: {uid: 12, routeContractVersion: 5}},
        expect.any(Function),
    )
    await expect(dataImportRepository.getRoutes(Number.NaN)).rejects.toThrow(/идентификатор/)
})

test('читает названия только из активного каталога маршрутов и различает пустые имена', async () => {
    request.mockImplementation(async (command, parse) =>
        parse(
            command.iface === 'catalog'
                ? [
                      {id: 5, type: 'route'},
                      {id: 6, type: 'route', deleted_at: '2026-01-01'},
                      {id: 7, type: 'other'},
                  ]
                : [
                      {id: 1071, catalog_id: 5, name: 'Основной'},
                      {id: 1072, catalog_id: 6, name: 'Удалённый'},
                      {id: 1073, catalog_id: 7, name: null},
                      {id: 1074, catalog_id: 5, name: 'Удалённый', deleted_at: '2026-01-01'},
                  ],
        ),
    )
    expect(await dataImportRepository.getRouteTypes()).toEqual([{id: 1071, name: 'Основной'}])
    expect(request).toHaveBeenCalledWith(
        {iface: apiIfaces.catalogItem, method: apiMethods.getList, where: 'catalog_id IN (5)'},
        expect.any(Function),
    )
    respond(
        [8, 9].map((id) => ({
            id,
            uid: 12,
            name: id === 8 ? '' : '   ',
            routeTypeId: 1071,
            routeContractVersion: 5,
            items: [],
        })),
    )
    expect(await dataImportRepository.getRoutes(12)).toEqual([
        {id: 8, uid: 12, name: 'Маршрут №8', routeTypeId: 1071, functionCount: 0},
        {id: 9, uid: 12, name: 'Маршрут №9', routeTypeId: 1071, functionCount: 0},
    ])
})

test('читает проекцию маршрута с пустой конфигурацией, но не считает повреждённую функцию', async () => {
    respond([
        {
            id: 8,
            uid: 12,
            name: null,
            routeContractVersion: 5,
            items: [{id: 81, measurementConfig: {}}],
        },
    ])
    expect(await dataImportRepository.getRoutes(12)).toEqual([
        {id: 8, uid: 12, name: 'Маршрут №8', functionCount: 1},
    ])
    respond([{id: 8, uid: 12, routeContractVersion: 5, items: [{id: '81'}]}])
    await expect(dataImportRepository.getRoutes(12)).rejects.toThrow('идентификатор')
})

test('не доверяет несовместимым capabilities и не вызывает произвольный серверный метод', async () => {
    respond({
        frontendApiContractVersion: 1,
        measureRouteAcquisitionSupported: true,
        routeBindingReadSupported: true,
    })
    expect(await dataImportRepository.getCapabilities('STD500')).toEqual({
        acquisition: true,
        bindings: true,
    })
    respond({
        frontendApiContractVersion: 999,
        measureRouteAcquisitionSupported: true,
        routeBindingReadSupported: true,
    })
    await expect(dataImportRepository.getCapabilities('STD500')).rejects.toThrow(
        /Эта версия обмена с прибором не поддерживается/,
    )
})

test('приём всегда использует persist false и проверяет предметный отказ внутри ответа', async () => {
    respond({
        isSuccess: false,
        uid: 12,
        measureRouteId: 8,
        deviceType: 'STD500',
        deviceKey: 'std500:4',
        persistRequested: false,
        writePerformed: false,
        blockReasons: ['Нет связи'],
        deviceReport: null,
    })
    const report = await dataImportRepository.acquire({
        family: 'STD500',
        deviceKey: 'std500:4',
        uid: 12,
        routeId: 8,
    })
    expect(report.success).toBe(false)
    expect(report.blockReasons).toEqual(['Нет связи'])
    expect(request).toHaveBeenCalledWith(
        {
            iface: 'hub',
            method: 'std500MeasureRouteAcquisitionRequest',
            data: {deviceKey: 'std500:4', uid: 12, measureRouteId: 8, persist: false},
        },
        expect.any(Function),
        {timeoutMs: 130000},
    )
})

test('не выдаёт несовпавший прибор, вложенный отказ и неизвестный счётчик за успешный приём', async () => {
    const target = {family: 'STD3300' as const, deviceKey: 'std:1', uid: 12, routeId: 8}
    respond({
        isSuccess: true,
        uid: 12,
        measureRouteId: 8,
        deviceType: 'STD3300',
        deviceKey: 'other',
        persistRequested: false,
        writePerformed: false,
        blockReasons: [],
        deviceReport: null,
    })
    await expect(dataImportRepository.acquire(target)).rejects.toThrow(/другого прибора/)
    respond({
        isSuccess: true,
        uid: 12,
        measureRouteId: 8,
        deviceType: 'STD3300',
        deviceKey: 'std:1',
        persistRequested: false,
        writePerformed: false,
        blockReasons: [],
        deviceReport: {isSuccess: false, noMeasuredData: true, points: []},
    })
    expect((await dataImportRepository.acquire(target)).success).toBe(false)
    respond({
        isSuccess: true,
        uid: 12,
        measureRouteId: 8,
        deviceType: 'STD3300',
        deviceKey: 'std:1',
        persistRequested: false,
        writePerformed: false,
        blockReasons: [],
        deviceReport: null,
    })
    expect((await dataImportRepository.acquire(target)).measuredPointCount).toBeNull()
})

test('отклоняет отчёт чужого маршрута и не подтверждает успех без вложенного isSuccess', async () => {
    const target = {family: 'STD3300' as const, deviceKey: 'std:1', uid: 12, routeId: 8}
    const base = {
        deviceKey: 'std:1',
        uid: 12,
        measureRouteId: 8,
        deviceType: 'STD3300',
        isSuccess: true,
        persistRequested: false,
        writePerformed: false,
        blockReasons: [],
        deviceReport: {measuredPointCount: 2},
    }
    respond({...base, measureRouteId: 99})
    await expect(dataImportRepository.acquire(target)).rejects.toThrow(/маршрута/)
    respond(base)
    expect((await dataImportRepository.acquire(target)).success).toBe(false)
})
