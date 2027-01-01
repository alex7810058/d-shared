import {expect, test} from 'vitest'

import {parseRoutes} from '../../../api/parsers'
import type {MeasureRoute, RouteItem} from '../../../model/types'
import {wireRoute} from '../../../Tests/fixtures'
import {std3300AnalyzerName, std3300SnapshotAnalyzerName} from './std3300-names'

function signal(
    id: number,
    sortOrder: number,
    legacyDirectionField: number,
    enabled = true,
): RouteItem {
    return {
        id,
        sortOrder,
        enabled,
        tagAddr: null,
        raw: {},
        measurementConfig: {
            standard: {fulcrumNo: 12, direction: 'Vert', inputKind: 'Signal', legacyDirectionField},
        },
    }
}

test('возвращает приборные направления и индекс датчика СТД-3300', () => {
    const point = {fulcrumNo: 12, inputKind: 'Signal'}
    expect(std3300AnalyzerName({...point, direction: 'Vert', legacyDirectionField: 33}, 2)).toBe(
        'Опора№12:v+h',
    )
    expect(
        std3300AnalyzerName({...point, direction: 'Horz', legacyDirectionField: 34}, 2, [
            signal(1, 0, 33),
        ]),
    ).toBeUndefined()
    expect(std3300AnalyzerName({...point, direction: 'Horz', legacyDirectionField: 34}, 1)).toBe(
        'Опора№12:h2',
    )
    expect(std3300AnalyzerName({...point, direction: 'Axial', legacyDirectionField: 4}, 2)).toBe(
        'Опора№12:a',
    )
    expect(std3300AnalyzerName({...point, direction: 'Vert', legacyDirectionField: 1}, 1)).toBe(
        'Опора№12:v',
    )
})

test('присоединяет скаляр к первой точке сигнала группы или к новой точке без индекса датчика', () => {
    const scalar = {
        id: 1,
        fulcrumNo: 12,
        direction: 'Vert',
        inputKind: 'Scalar',
        legacyDirectionField: 97,
    }
    const routeItems = [
        signal(1, 0, 97),
        signal(3, 3, 65),
        signal(2, 2, 33),
        signal(4, 1, 1, false),
    ]
    expect(std3300AnalyzerName(scalar, 1, routeItems)).toBe('Опора№12:v2')
    expect(std3300AnalyzerName(scalar, 1, [routeItems[0]!])).toBe('Опора№12:v')
})

test('снимает имя PointName из соответствующих байтов родного снимка', () => {
    const payload = new Uint8Array(416)
    // Номер точки в исходном приборном маршруте может отличаться от порядка в этом агрегате.
    new DataView(payload.buffer).setUint16(0, 58, true)
    payload.set([0xce, 0xef, 0xee, 0xf0, 0xe0, 0xb9, 0x32, 0x3a, 0x76], 172)
    const item = {
        id: 91,
        sortOrder: 1,
        enabled: true,
        tagAddr: null,
        measurementConfig: {standard: {fulcrumNo: 2, direction: 'Vert'}},
        raw: {},
    }
    const otherPayload = payload.slice()
    new DataView(otherPayload.buffer).setUint16(0, 59, true)
    otherPayload[178] = 0x31
    const route: MeasureRoute = {
        id: 8,
        uid: 12,
        name: 'Тестовый маршрут',
        routeTypeId: 17,
        items: [item],
        raw: {
            id: 8,
            uid: 12,
            routeContractVersion: 5,
            deviceSnapshot: {
                deviceType: 'STD3300',
                points: [
                    {
                        sourcePointNumber: 58,
                        pointPayloadBase64: btoa(String.fromCharCode(...payload)),
                        pointPayloadSha256: '',
                        normalizedSemanticSha256: '',
                        parameterPayloadBase64: '',
                        parameterPayloadSha256: '',
                    },
                    {
                        sourcePointNumber: 59,
                        pointPayloadBase64: btoa(String.fromCharCode(...otherPayload)),
                        pointPayloadSha256: '',
                        normalizedSemanticSha256: '',
                        parameterPayloadBase64: '',
                        parameterPayloadSha256: '',
                    },
                ],
            },
        },
    }
    expect(std3300SnapshotAnalyzerName(route, item)).toBe('Опора№2:v')
    expect(
        std3300SnapshotAnalyzerName(route, {
            ...item,
            measurementConfig: {standard: {fulcrumNo: 2, direction: 'Horz'}},
        }),
    ).toBeUndefined()
    const point = route.raw.deviceSnapshot?.points?.[0]
    if (!point) throw new Error('Отсутствует проверяемый снимок.')
    point.sourcePointNumber = 59
    expect(std3300SnapshotAnalyzerName(route, item)).toBeUndefined()
})

test('читает два разных имени точек одной опоры и направления из снимка API', () => {
    const points = [58, 59].map((sourcePointNumber, index) => {
        const payload = new Uint8Array(416)
        new DataView(payload.buffer).setUint16(0, sourcePointNumber, true)
        payload.set([0xce, 0xef, 0xee, 0xf0, 0xe0, 0xb9, 0x32, 0x3a, 0x76, index ? 0x32 : 0], 172)
        return {
            sourcePointNumber,
            pointPayloadBase64: btoa(String.fromCharCode(...payload)),
            pointPayloadSha256: 'a'.repeat(64),
            normalizedSemanticSha256: 'b'.repeat(64),
            parameterPayloadBase64: null,
            parameterPayloadSha256: null,
        }
    })
    const items = [91, 92].map((id, index) => ({
        ...wireRoute.items[0]!,
        id,
        sortOrder: 10 + index,
        measurementConfig: {standard: {deviceType: 'STD3300', fulcrumNo: 2, direction: 'Vert'}},
    }))
    const [route] = parseRoutes(
        [{...wireRoute, items, deviceSnapshot: {deviceType: 'STD3300', points}}],
        12,
    )
    if (!route) throw new Error('Маршрут не прочитан.')
    expect(route.items.map((item) => std3300SnapshotAnalyzerName(route, item))).toEqual([
        'Опора№2:v',
        'Опора№2:v2',
    ])
    const unordered = {...route, items: route.items.map((item) => ({...item, sortOrder: 0}))}
    expect(unordered.items.map((item) => std3300SnapshotAnalyzerName(unordered, item))).toEqual([
        undefined,
        undefined,
    ])
})
