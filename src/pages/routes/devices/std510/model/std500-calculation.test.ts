import {expect, test} from 'vitest'

import type {RouteItem} from '../../../model/types'
import {calculationSource, findCalculationSourceRoute} from './std510-calculation'

test('выбирает включённый сигнал СТД-500 для расчётного маршрута', () => {
    const item = {
        id: 81,
        enabled: true,
        sortOrder: 0,
        tagAddr: null,
        raw: {},
        measurementConfig: {
            standard: {
                deviceType: 'STD500',
                inputKind: 'Signal',
                mode: 'Ordinary',
                size: 8192,
                input: 'PlugAndPlay',
                units: 'Speed',
                direction: 'Horz',
                fulcrumNo: 1,
                upperFreq: 1000,
                filterFreq: 12.5,
                avgCount: 1,
            },
        },
    } as RouteItem
    expect(calculationSource(item, 'STD500')?.body.deviceType).toBe('STD500')
    expect(calculationSource(item)).toBeNull()
})

test('находит сохранённый измерительный маршрут СТД-500 для расчёта', () => {
    const config = {
        deviceType: 'STD500',
        inputKind: 'Signal',
        mode: 'Ordinary',
        size: 8192,
        input: 'PlugAndPlay',
        units: 'Speed',
        direction: 'Horz',
        fulcrumNo: 1,
        upperFreq: 1000,
        filterFreq: 12.5,
        avgCount: 1,
    }
    const route = {
        id: 8,
        uid: 12,
        name: 'Основной',
        routeTypeId: 1,
        raw: {targetDeviceTypeCode: 21},
        items: [
            {
                id: 81,
                enabled: true,
                sortOrder: 0,
                tagAddr: null,
                raw: {},
                measurementConfig: {standard: config},
            },
        ],
    } as unknown as import('../../../model/types').MeasureRoute
    const draft = {id: 18, uid: 12, name: 'Расчётный', measureRouteId: route.id, items: []}
    const otherMeasureRoute = {...route, id: 7}
    const savedCalculation = {...route, id: draft.id}
    const otherCalculation = {...route, id: 19}
    expect(
        findCalculationSourceRoute(draft, [otherMeasureRoute, route], 'STD500', [savedCalculation]),
    ).toMatchObject({id: 8, items: [{id: 81}]})
    expect(
        findCalculationSourceRoute(draft, [otherMeasureRoute, route], 'STD500', [otherCalculation]),
    ).toBeUndefined()
})
