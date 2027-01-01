import {expect, test} from 'vitest'

import {parseRoutes} from '../api/parsers'
import {routeEditorDeviceState} from './route-legacy-actions'
import {
    hasUndefinedRouteSource,
    savedRouteAnalyzers,
    sortMeasurementRouteOptions,
} from './route-selection'
import {selectionAfterDelete} from './utils'

test('упорядочивает сохранённые и отсутствующие виды маршрутов', () => {
    const options = [
        {value: '2', label: 'Специальный · 9 функц.'},
        {value: 'standard', label: 'Основной · 0 функц.'},
        {value: 'rms', label: 'СКЗ · 0 функц.'},
        {value: '3', label: 'Другой · 0 функц.'},
    ]
    expect(sortMeasurementRouteOptions(options).map(({value}) => value)).toEqual([
        'standard',
        '2',
        'rms',
        '3',
    ])
})

function routeWithDeviceConfigs(configs: Record<string, string | number | null>[]) {
    return parseRoutes(
        [
            {
                id: 8,
                uid: 12,
                routeTypeId: 17,
                name: 'Обход',
                routeContractVersion: 5,
                targetDeviceTypeCode: 21,
                deviceSnapshot: null,
                items: configs.map((config, index) => ({
                    id: 91 + index,
                    enabled: true,
                    sortOrder: index,
                    measurementConfig: {
                        standard: {inputKind: 'Signal', fulcrumNo: 1, direction: 'Vert', ...config},
                    },
                })),
            },
        ],
        12,
    )[0]!
}

const devices = [
    [16, 'Falcon'],
    [18, 'СТД-3300'],
    [21, 'СТД-500'],
    [22, 'СТД-510'],
] as const
for (const [source, name] of devices) {
    for (const [target, selected] of devices) {
        if (source === target) continue
        test(`${name} → ${selected} распознаёт прибор по коду функции`, () => {
            const route = routeWithDeviceConfigs([
                {deviceType: 'Undefined', legacyDeviceTypeField: source},
            ])
            expect(routeEditorDeviceState(route, selected)).toMatchObject({
                mismatch: true,
                conversionNeeded: true,
                conversionTarget: target,
                undefinedSource: false,
            })
        })
    }
}

test('предлагает пересчёт смешанного состава с неопределённой функцией', () => {
    const route = routeWithDeviceConfigs([
        {deviceType: 'Undefined', legacyDeviceTypeField: -1},
        {deviceType: 'STD500', legacyDeviceTypeField: 21},
    ])
    expect(savedRouteAnalyzers(route)).toEqual([{key: 'STD500', label: 'STD-500'}])
    expect(hasUndefinedRouteSource(route)).toBe(true)
})

test.each([-1, null, 'неизвестно'])(
    'числовое приборное поле %s определяет неопределённый источник при известной подписи',
    (legacyDeviceTypeField) => {
        const route = routeWithDeviceConfigs([
            {deviceType: 'STD500', legacyDeviceTypeField: 21},
            {deviceType: 'STD500', legacyDeviceTypeField},
        ])
        expect(hasUndefinedRouteSource(route)).toBe(true)
    },
)

test('сохраняет известный числовой код и семантические функции без сырого кода', () => {
    expect(
        hasUndefinedRouteSource(
            routeWithDeviceConfigs([
                {deviceType: 'Undefined', legacyDeviceTypeField: 21},
                {deviceType: 'STD500'},
            ]),
        ),
    ).toBe(false)
})

test('не скрывает неопределённые функции за известным прибором заголовка', () => {
    const [route] = parseRoutes(
        [
            {
                id: 8,
                uid: 12,
                routeTypeId: 17,
                name: 'Обход',
                routeContractVersion: 5,
                targetDeviceTypeCode: 22,
                deviceSnapshot: null,
                items: [
                    {
                        id: 91,
                        enabled: true,
                        sortOrder: 0,
                        measurementConfig: {
                            standard: {
                                deviceType: 'Undefined',
                                inputKind: 'Signal',
                                fulcrumNo: 1,
                                direction: 'Vert',
                            },
                        },
                    },
                ],
            },
        ],
        12,
    )
    expect(savedRouteAnalyzers(route!)).toEqual([{key: 'STD510', label: 'STD-510'}])
    expect(hasUndefinedRouteSource(route!)).toBe(true)
})

test('явный код пустого заголовка имеет приоритет над сохранённым расширением СТД-3300', () => {
    const [route] = parseRoutes(
        [
            {
                id: 8,
                uid: 12,
                routeTypeId: 17,
                name: 'Обход',
                routeContractVersion: 5,
                targetDeviceTypeCode: 21,
                deviceSnapshot: null,
                items: [],
                deviceExtension: {kind: 'STD3300', contractVersion: 1, config: {usedChannels: 1}},
            },
        ],
        12,
    )
    expect(savedRouteAnalyzers(route!)).toEqual([{key: 'STD500', label: 'STD-500'}])
    expect(hasUndefinedRouteSource(route!)).toBe(false)
})

test('после удаления функция выбирается в порядке дерева, включая соседние направления и опоры', () => {
    const {items} = routeWithDeviceConfigs([{}, {fulcrumNo: 2}, {direction: 'Horiz'}, {}])
    expect(selectionAfterDelete(items, 91)).toBe(94)
    expect(selectionAfterDelete(items, 94)).toBe(93)
    expect(selectionAfterDelete(items, 93)).toBe(92)
    expect(selectionAfterDelete(items, 92)).toBe(93)
    expect(selectionAfterDelete(items.slice(0, 1), 91)).toBeNull()
})
