import {expect, test} from 'vitest'

import type {RouteItem} from '../model/types'
import {functionTreeLabel} from './utils'

test.each(['STD500', 'STD510', 'STD3300'])(
    'показывает сохранённое ручное имя функции %s в дереве измерений',
    (deviceType) => {
        const item = routeItem(deviceType, 'Замер насоса')
        expect(functionTreeLabel(item)).toBe('Замер насоса')
        expect(functionTreeLabel(item, true)).not.toBe('Замер насоса')
        expect(functionTreeLabel(routeItem(deviceType, null))).toBe('Си1000п')
    },
)

function routeItem(deviceType: string, displayName: string | null): RouteItem {
    return {
        id: 1,
        tagAddr: '01',
        enabled: true,
        sortOrder: 0,
        measurementConfig: {
            standard: {
                deviceType,
                direction: 'Vert',
                fulcrumNo: 1,
                inputKind: 'Signal',
                mode: 'Ordinary',
                upperFreq: 1000,
                displayName,
            },
        },
        raw: {},
    }
}
