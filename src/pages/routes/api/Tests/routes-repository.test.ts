import {beforeEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {wireRoute} from '../../Tests/fixtures'
import {applyFields, fingerprint, functionFields, readOnlyReason} from '../../utils/utils'
import {parseChannels, parseRoutes, parseRouteTypes} from '../parsers'
import {routesRepository} from '../routes-repository'

beforeEach(() => vi.restoreAllMocks())

test('сохраняет неизвестные поля конфигурации и проверяет повторное чтение', async () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    const draft = {...base, name: 'Обход'}
    let persisted = structuredClone(wireRoute)
    const calls: string[] = []
    const requestSpy = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        calls.push(request.method)
        if (request.method === 'putMeasureRoute') {
            const payload = request.data as {measureRoute: typeof wireRoute}

            persisted = {...payload.measureRoute, routeContractVersion: 5, deviceSnapshot: null}
            return parse({
                routeContractVersion: 5,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: 1,
                itemIdMap: null,
                routeIdMap: null,
            })
        }
        return parse([persisted])
    })
    const saved = await routesRepository.save(base, draft)
    const write = requestSpy.mock.calls.find(
        ([request]) => request.method === 'putMeasureRoute',
    )?.[0].data as {
        measureRoute: typeof wireRoute
    }
    expect(write.measureRoute.items[0]).not.toHaveProperty('deviceId')
    expect(saved.name).toBe('Обход')
    expect(saved.items[0]!.measurementConfig).toEqual(base.items[0]!.measurementConfig)
    expect(calls).toEqual(['getMeasureRoutes', 'putMeasureRoute', 'getMeasureRoutes'])
})

test('отказывается от записи при изменении базы другим пользователем', async () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse([{...wireRoute, name: 'Изменено извне'}]))
    await expect(routesRepository.save(base, {...base, name: 'Обход'})).rejects.toThrow(
        'Сохранённая версия маршрута изменилась',
    )
    expect(request).toHaveBeenCalledTimes(1)
})

test('не объявляет успех при несовпадении повторного чтения', async () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) =>
        parse(
            request.method === 'putMeasureRoute'
                ? {routeContractVersion: 5, measureRoutesSaved: 1, measureRouteItemsSaved: 1}
                : [wireRoute],
        ),
    )
    await expect(routesRepository.save(base, {...base, name: 'Обход'})).rejects.toThrow(
        'Сохранение не подтверждено.',
    )
})

test('приборный снимок и неоднозначная обёртка блокируют запись', () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    expect(readOnlyReason({...base, raw: {...base.raw, deviceSnapshot: {opaque: true}}})).toContain(
        'снимок',
    )
    expect(
        readOnlyReason({...base, items: [{...base.items[0]!, measurementConfig: {mode: 'x'}}]}),
    ).toContain('вариант')
    const unbound = {
        ...base.items[0]!,
        measurementConfig: {
            standard: {
                ...wireRoute.items[0]!.measurementConfig.standard,
                deviceType: 'STD3300',
                unitChannelNo: null,
            },
        },
    }
    expect(readOnlyReason({...base, items: [unbound]})).toContain('приборный адаптер')
})

test('поля формы не теряют неизвестную часть и порядок ключей не создаёт конфликт', () => {
    const base = parseRoutes([wireRoute], 12)[0]!.items[0]!
    const changed = applyFields(base, {...functionFields(base), upperFreq: 2000})
    expect(changed.measurementConfig.standard).toMatchObject({
        upperFreq: 2000,
        extension: {preserve: [1, 'x']},
    })
    expect(fingerprint({a: 1, b: 2})).toBe(fingerprint({b: 2, a: 1}))
})

test('проверяет uid, версию и повторяющиеся ID', () => {
    expect(() => parseRoutes([wireRoute], 13)).toThrow('агрегату')
    expect(() => parseRoutes([{...wireRoute, routeContractVersion: 4}], 12)).toThrow('версии')
    expect(() =>
        parseRoutes([{...wireRoute, items: [...wireRoute.items, ...wireRoute.items]}], 12),
    ).toThrow('Повторяющиеся')
})

test('проверяет карту временных ID копий перед подтверждением сохранения', async () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    const draft = {
        ...base,
        items: [...base.items, {...structuredClone(base.items[0]!), id: -1, sortOrder: 1}],
    }
    let saved = structuredClone(wireRoute)
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === 'putMeasureRoute') {
            saved = {
                ...wireRoute,
                items: [...wireRoute.items, {...wireRoute.items[0]!, id: 82, sortOrder: 1}],
            }
            return parse({
                routeContractVersion: 5,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: 2,
                itemIdMap: {'-1': 82},
            })
        }
        return parse([saved])
    })
    expect((await routesRepository.save(base, draft)).items.map((item) => item.id)).toEqual([
        81, 82,
    ])
})

test('не подтверждает запись, если сервер не вернул карту новой функции', async () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    const draft = {
        ...base,
        items: [...base.items, {...structuredClone(base.items[0]!), id: -1, sortOrder: 1}],
    }
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) =>
        parse(
            request.method === 'putMeasureRoute'
                ? {routeContractVersion: 5, measureRoutesSaved: 1, measureRouteItemsSaved: 2}
                : [wireRoute],
        ),
    )
    await expect(routesRepository.save(base, draft)).rejects.toThrow('Сохранение не подтверждено.')
})

test('использует отдельный метод СТД-500 и требует явного отсутствия выгрузки', async () => {
    const wire = {
        ...wireRoute,
        items: [
            {
                ...wireRoute.items[0]!,
                measurementConfig: {
                    standard: {
                        ...wireRoute.items[0]!.measurementConfig.standard,
                        deviceType: 'STD500',
                        legacyAggregateIdentity: 'TEST',
                        unitChannelNo: null,
                        upperFreq: 1000,
                        size: 8192,
                        avgCount: 1,
                        filterFreq: 12.5,
                        units: 'Speed',
                        input: 'PlugAndPlay',
                    },
                },
            },
        ],
    }
    const base = parseRoutes([wire], 12)[0]!
    let saved = structuredClone(wire)
    const spy = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === 'std500RouteSaveRequest') {
            saved = {...saved, name: 'Изменено'}
            return parse({
                routeContractVersion: 1,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: 1,
                deviceWritePerformed: false,
                saveIsUpload: false,
            })
        }
        return parse([saved])
    })
    await expect(
        routesRepository.save(
            base,
            {...base, name: 'Изменено'},
            {std500: true, directions: ['Vert'], modes: ['Ordinary']},
        ),
    ).resolves.toMatchObject({name: 'Изменено'})
    expect(spy.mock.calls.map(([request]) => request.method)).toEqual([
        'getMeasureRoutes',
        'std500RouteSaveRequest',
        'getMeasureRoutes',
    ])
})

test('читает диагностические функции v5 без вымышленных enabled и sortOrder в ответе', () => {
    const route = parseRoutes(
        [
            {
                id: 18,
                uid: 12,
                name: 'Диагностика',
                routeContractVersion: 5,
                measureRoute: {id: 8, routeTypeId: 17},
                items: [{id: 81, diagnosisConfig: null}],
            },
        ],
        12,
        true,
    )[0]!
    expect(route.routeTypeId).toBe(17)
    expect(route.items[0]!.raw).toEqual({id: 81, diagnosisConfig: null})
})

test('сохраняет плоские и пустые конфигурации v5 для просмотра, отклоняя неверные типы полей', () => {
    const body = wireRoute.items[0]!.measurementConfig.standard
    for (const measurementConfig of [{}, {...body, size: null, unitChannelNo: null}]) {
        const route = parseRoutes(
            [{...wireRoute, items: [{...wireRoute.items[0]!, measurementConfig}]}],
            12,
        )[0]!
        expect(route.items[0]!.measurementConfig).toEqual(measurementConfig)
        expect(readOnlyReason(route)).toContain('вариант')
    }
    expect(() =>
        parseRoutes(
            [
                {
                    ...wireRoute,
                    items: [
                        {
                            ...wireRoute.items[0]!,
                            measurementConfig: {standard: {...body, upperFreq: '1000'}},
                        },
                    ],
                },
            ],
            12,
        ),
    ).toThrow('Некорректная функция маршрута')
})

test('читает nullable-имя диагностического маршрута и не теряет исходное значение', () => {
    const route = parseRoutes(
        [{id: 18, uid: 12, name: null, routeContractVersion: 5, items: [], measureRoute: null}],
        12,
        true,
    )[0]!
    expect(route.name).toBe('Маршрут №18')
    expect(route.raw.name).toBeNull()
})

test('запрашивает только действующие каталоги маршрутов и сохраняет порядок ответа', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) =>
        parse(
            command.iface === apiIfaces.catalog
                ? [
                      {id: 8, type: 'route'},
                      {id: 4, type: 'other'},
                      {id: 1},
                      {type: 'other'},
                      {id: 0, type: 'other', deleted_at: '2026-01-01'},
                      {id: 5, type: 'route'},
                      {id: 6, type: 'route', deleted_at: '2026-01-01'},
                  ]
                : [
                      {id: 20, catalog_id: 8, name: 'Б'},
                      {id: 22, catalog_id: 4, name: 'Другой'},
                      {id: 23, catalog_id: 8, name: 'Удалён', deleted_at: '2026-01-01'},
                      {id: 18, catalog_id: 5, name: 'А'},
                  ],
        ),
    )
    expect(await routesRepository.getTypes()).toEqual([
        {id: 20, name: 'Б'},
        {id: 18, name: 'А'},
    ])
    expect(request).toHaveBeenCalledTimes(2)
    expect(request).toHaveBeenLastCalledWith(
        {iface: apiIfaces.catalogItem, method: apiMethods.getList, where: 'catalog_id IN (5,8)'},
        expect.any(Function),
    )
})

test('без активного каталога маршрутов не запрашивает элементы', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) =>
            parse([{id: 5, type: 'route', deleted_at: '2026-01-01'}]),
        )
    expect(await routesRepository.getTypes()).toEqual([])
    expect(request).toHaveBeenCalledTimes(1)
})

test('отбрасывает некорректный номер каталога до запроса элементов', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse([{id: 1.5, type: 'route'}]))
    await expect(routesRepository.getTypes()).rejects.toThrow('Некорректный идентификатор')
    expect(request).toHaveBeenCalledTimes(1)
})

test('получает варианты из каталога и каналы из DTO агрегата по id', () => {
    expect(
        parseRouteTypes(new Set([5]), [
            {id: 17, catalog_id: 5, name: 'Основной'},
            {id: 18, catalog_id: 6, name: 'Лишний'},
        ]),
    ).toEqual([{id: 17, name: 'Основной'}])
    expect(
        parseChannels([{id: 12, channels: [{uid: 12, unitChannelNo: 1, name: 'Вибрация'}]}], 12),
    ).toEqual([{no: 1, name: 'Вибрация'}])
})
