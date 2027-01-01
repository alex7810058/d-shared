import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {ApiResponseError, diezApi} from '@/shared/api'

import type {Std3300Creation} from '../../model/creation'
import type {MeasureRoute} from '../../model/types'
import {wireRoute} from '../../Tests/fixtures'
import {reconcileStd3300Creation} from '../../utils/creation'
import {creationRepository, CreationUncertainError, parseModels} from '../creation-repository'
import {parseRoutes} from '../parsers'
import {routesRepository} from '../routes-repository'

const types = [
    {id: 17, name: 'Основной'},
    {id: 18, name: 'Специальный'},
    {id: 19, name: 'СКЗ'},
]
const models = [
    {id: 35, name: 'СТД-3300'},
    {id: 7, name: 'СТД-500'},
    {id: 10, name: 'СТД-510'},
    {id: 13, name: 'Falcon'},
]
const config = {usedChannels: 1 as const, channelSensitivity1: null, channelSensitivity2: null}
const profiles = {
    standard: [
        [1000, 16384],
        [16000, 65536],
    ],
    special: [[2000, 32768]],
    rms: [[1000, 16384]],
}

function input(template: Std3300Creation['template'] = 'standard'): Std3300Creation {
    return {
        uid: 12,
        modelId: 35,
        routeTypeId: template === 'standard' ? 17 : template === 'special' ? 18 : 19,
        name: 'Обход',
        template,
        groups: [{fulcrumNo: 1, direction: 'Vert'}],
        config,
    }
}
function savedRoute(data: Std3300Creation): MeasureRoute {
    return parseRoutes(
        [
            {
                ...wireRoute,
                name: data.name,
                routeTypeId: data.routeTypeId,
                targetDeviceTypeCode: 18,
                deviceExtension: {kind: 'STD3300', contractVersion: 1, config},
                items: profiles[data.template].map(([upperFreq, size], index) => ({
                    id: 81 + index,
                    enabled: true,
                    sortOrder: index,
                    tagAddr: `Опора1:${index}`,
                    measurementConfig: {
                        [data.template]: {
                            fulcrumNo: 1,
                            direction: 'Vert',
                            inputKind: 'Signal',
                            mode: 'Ordinary',
                            units: 'Accel',
                            scale: 'Linear',
                            avgCount: 0,
                            filterFreq: 5,
                            input: 'PlugAndPlay',
                            deviceType: 'STD3300',
                            unitChannelNo: null,
                            signalValueType: 'Rms',
                            synchronization: 'Free',
                            warnLimit: 20,
                            alarmLimit: 40,
                            upperFreq,
                            size,
                        },
                    },
                })),
            },
        ],
        12,
    )[0]!
}
beforeEach(() => {
    vi.spyOn(creationRepository, 'getModels').mockResolvedValue(parseModels(models))
    vi.spyOn(creationRepository, 'getStd3300Capabilities').mockResolvedValue(true)
    vi.spyOn(routesRepository, 'getTypes').mockResolvedValue(types)
})
afterEach(() => vi.restoreAllMocks())

function response(data: Std3300Creation, change?: (route: MeasureRoute) => void) {
    const saved = savedRoute(data)
    change?.(saved)
    vi.spyOn(routesRepository, 'getRoutes').mockResolvedValueOnce([]).mockResolvedValue([saved])
    return vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
        parse({
            routeContractVersion: 5,
            measureRoutesSaved: 1,
            measureRouteItemsSaved: saved.items.length,
            routeIdMap: {'-1': 8},
            itemIdMap: Object.fromEntries(saved.items.map((item, index) => [-index - 1, item.id])),
        }),
    )
}

test.each(['standard', 'special', 'rms'] as const)(
    'контракт синтеза %s подтверждает параметры, конфигурацию и карты ID чтением',
    async (template) => {
        const data = input(template)
        const request = response(data)
        const saved = await creationRepository.create(data)
        expect(saved.id).toBe(8)
        expect(saved.items).toHaveLength(profiles[template].length)
        expect(request).toHaveBeenCalledTimes(1)
        expect(request.mock.calls[0]![0].data).toMatchObject({
            uid: 12,
            routeContractVersion: 5,
            measureRoute: {
                id: -1,
                targetDeviceTypeCode: 18,
                items: [],
                deviceExtension: {config, synthesis: {template, groups: data.groups}},
            },
        })
    },
)

test('не дополняет пустой каталог моделей и проверяет поддержку до записи', async () => {
    expect(parseModels([])).toEqual([])
    vi.spyOn(creationRepository, 'getStd3300Capabilities').mockResolvedValue(false)
    const request = response(input())
    await expect(creationRepository.create(input())).rejects.toThrow(
        'Создание маршрута для выбранной модели не подтверждено.',
    )
    expect(request).not.toHaveBeenCalled()
})

test('не подтверждает создание при неверной карте ID маршрута', async () => {
    const request = response(input())
    request.mockImplementation(async (_request, parse) =>
        parse({
            routeContractVersion: 5,
            measureRoutesSaved: 1,
            measureRouteItemsSaved: 2,
            routeIdMap: {'-1': 9},
            itemIdMap: {'-1': 81, '-2': 82},
        }),
    )
    await expect(creationRepository.create(input())).rejects.toThrow(
        'Не удалось подтвердить создание маршрута',
    )
})

test.each(['incomplete', 'modified', 'config'] as const)(
    'не подтверждает испорченный readback: %s',
    async (shape) => {
        response(input(), (saved) => {
            if (shape === 'incomplete') saved.items.pop()
            if (shape === 'modified') saved.items[0]!.measurementConfig.standard!.upperFreq = 42
            if (shape === 'config')
                saved.raw.deviceExtension = {
                    kind: 'STD3300',
                    contractVersion: 1,
                    config: {...config, usedChannels: 2},
                }
        })
        await expect(creationRepository.create(input())).rejects.toThrow(
            'Не удалось подтвердить создание маршрута',
        )
    },
)

test('распознаёт имя «Фалькон» из серверного справочника', () => {
    expect(parseModels([{id: 13, name: 'Фалькон'}])).toEqual([
        {id: 13, name: 'Фалькон', family: 'FALCON'},
    ])
})

test.each([
    ['STD500', 21],
    ['STD510', 22],
    ['FALCON', 16],
] as const)(
    'пустой заголовок %s остаётся отдельным строгим контрактом с повторным чтением',
    async (family, code) => {
        const saved = parseRoutes(
            [{...wireRoute, name: 'Обход', targetDeviceTypeCode: code, items: []}],
            12,
        )[0]!
        vi.spyOn(routesRepository, 'getRoutes').mockResolvedValueOnce([]).mockResolvedValue([saved])
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
            parse({
                routeContractVersion: 5,
                targetDeviceTypeCode: code,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: 0,
                saveIsUpload: false,
                persistedMeasureRouteId: 8,
                routeIdMap: {'-1': 8},
            }),
        )
        const result = await creationRepository.createEmpty({
            uid: 12,
            ...(family === 'STD500' ? {family, modelId: 7} : {family}),
            routeTypeId: 17,
            name: 'Обход',
        })
        expect(result.items).toEqual([])
        expect(request).toHaveBeenCalledTimes(1)
        expect(request.mock.calls[0]![0].data).toMatchObject({
            measureRoute: {targetDeviceTypeCode: code, items: []},
        })
    },
)

test('пустой заголовок с другим кодом прибора не считается подтверждённым', async () => {
    const saved = parseRoutes(
        [{...wireRoute, name: 'Обход', targetDeviceTypeCode: 21, items: []}],
        12,
    )[0]!
    vi.spyOn(routesRepository, 'getRoutes').mockResolvedValueOnce([]).mockResolvedValue([saved])
    vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
        parse({
            routeContractVersion: 5,
            targetDeviceTypeCode: 22,
            measureRoutesSaved: 1,
            measureRouteItemsSaved: 0,
            saveIsUpload: false,
            persistedMeasureRouteId: 8,
            routeIdMap: {'-1': 8},
        }),
    )
    await expect(
        creationRepository.createEmpty({
            uid: 12,
            family: 'STD510',
            routeTypeId: 17,
            name: 'Обход',
        }),
    ).rejects.toThrow('Не удалось подтвердить создание маршрута')
})

test('СТД-3300 отклоняет появившийся вид при собственном свежем чтении до записи', async () => {
    vi.spyOn(routesRepository, 'getRoutes').mockResolvedValue([savedRoute(input())])
    const request = vi.spyOn(diezApi, 'request')
    await expect(creationRepository.create(input())).rejects.toThrow('этого вида уже существует')
    expect(request).not.toHaveBeenCalled()
})

test('СТД-3300 отличает явный отказ API от неизвестного результата записи', async () => {
    vi.spyOn(routesRepository, 'getRoutes').mockResolvedValue([])
    vi.spyOn(diezApi, 'request').mockRejectedValue(new ApiResponseError('Отказ в создании'))
    const error = await creationRepository.create(input()).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(CreationUncertainError)
    expect((error as Error).message).toContain('Не удалось создать маршрут')
})

test.each(['standard', 'special', 'rms'] as const)(
    'проверка неопределённого создания %s принимает только новый точный состав',
    (template) => {
        const data = input(template)
        const saved = savedRoute(data)
        expect(reconcileStd3300Creation([saved], data, [7]).id).toBe(8)
        expect(() => reconcileStd3300Creation([saved], data, [8])).toThrow(
            'Повторная запись заблокирована',
        )
        expect(() => reconcileStd3300Creation([saved, {...saved, id: 9}], data, [])).toThrow(
            'однозначно',
        )
        expect(() =>
            reconcileStd3300Creation(
                [saved],
                {...data, groups: [{fulcrumNo: 2, direction: 'Vert'}]},
                [],
            ),
        ).toThrow('подтверждённым составом')
        expect(() =>
            reconcileStd3300Creation(
                [saved],
                {...data, config: {...config, channelSensitivity1: 100}},
                [],
            ),
        ).toThrow('подтверждённым составом')
    },
)

test.each([
    ['STD510', 22],
    ['FALCON', 16],
] as const)(
    'G1 создаёт %s через подтверждённый тип даже при недоступном каталоге runtime-моделей',
    async (family, code) => {
        const saved = parseRoutes(
            [{...wireRoute, name: 'Обход', targetDeviceTypeCode: code, items: []}],
            12,
        )[0]!
        const readRoutes = vi.spyOn(routesRepository, 'getRoutes')
        readRoutes.mockResolvedValueOnce([]).mockResolvedValue([saved])
        const readModels = vi
            .spyOn(creationRepository, 'getModels')
            .mockRejectedValue(new Error('Каталог недоступен'))
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
            parse({
                routeContractVersion: 5,
                targetDeviceTypeCode: code,
                measureRoutesSaved: 1,
                measureRouteItemsSaved: 0,
                saveIsUpload: false,
                persistedMeasureRouteId: 8,
                routeIdMap: {'-1': 8},
            }),
        )
        const result = await creationRepository.createManual({
            uid: 12,
            family,
            routeTypeId: 17,
            name: 'Обход',
        })
        expect(result).toBe(saved)
        expect(readModels).not.toHaveBeenCalled()
        expect(readRoutes).toHaveBeenCalledTimes(2)
        expect(request).toHaveBeenCalledTimes(1)
        expect(request.mock.calls[0]![0].data).toEqual({
            uid: 12,
            measureRoute: {
                id: -1,
                uid: 12,
                routeTypeId: 17,
                name: 'Обход',
                targetDeviceTypeCode: code,
                items: [],
            },
        })
    },
)

test('G1 отклоняет появившийся маршрут этого вида до записи независимо от семейства', async () => {
    const saved = parseRoutes([{...wireRoute, targetDeviceTypeCode: 16, items: []}], 12)
    vi.spyOn(routesRepository, 'getRoutes').mockResolvedValue(saved)
    const request = vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('Запись отправлена'))
    await expect(
        creationRepository.createManual({
            uid: 12,
            family: 'STD510',
            routeTypeId: 17,
            name: 'Обход',
        }),
    ).rejects.toThrow('этого вида уже существует')
    expect(request).not.toHaveBeenCalled()
})

test.each([
    ['measureRoutesSaved', 0],
    ['measureRouteItemsSaved', 1],
    ['saveIsUpload', true],
] as const)('G1 считает поле %s=%s неподтверждённым результатом', async (field, value) => {
    const saved = parseRoutes(
        [{...wireRoute, name: 'Обход', targetDeviceTypeCode: 22, items: []}],
        12,
    )
    vi.spyOn(routesRepository, 'getRoutes').mockResolvedValueOnce([]).mockResolvedValue(saved)
    vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
        parse({
            routeContractVersion: 5,
            targetDeviceTypeCode: 22,
            measureRoutesSaved: 1,
            measureRouteItemsSaved: 0,
            saveIsUpload: false,
            persistedMeasureRouteId: 8,
            routeIdMap: {'-1': 8},
            [field]: value,
        }),
    )
    await expect(
        creationRepository.createManual({
            uid: 12,
            family: 'STD510',
            routeTypeId: 17,
            name: 'Обход',
        }),
    ).rejects.toBeInstanceOf(CreationUncertainError)
})

test.each([
    ['error: db not connected', false],
    ['saveEmptyMeasureRouteHeader: unit uid=12 not found.', false],
    ['Connection terminated unexpectedly', true],
] as const)('G1 классифицирует ответ %s по определённости исхода', async (message, uncertain) => {
    vi.spyOn(routesRepository, 'getRoutes').mockResolvedValue([])
    vi.spyOn(diezApi, 'request').mockRejectedValue(new ApiResponseError(message))
    const result = await creationRepository
        .createManual({uid: 12, family: 'STD510', routeTypeId: 17, name: 'Обход'})
        .catch((error: unknown) => error)
    expect(result).toBeInstanceOf(Error)
    expect(result instanceof CreationUncertainError).toBe(uncertain)
})
