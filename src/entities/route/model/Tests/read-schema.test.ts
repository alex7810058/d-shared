import {expect, expectTypeOf, test} from 'vitest'

import {measurementConfigSchema, measureRouteItemSchema} from '../read-schema'

test('читает пустую, плоскую и обёрнутую конфигурации без потери JSON-расширений', () => {
    expect(measurementConfigSchema.parse({})).toEqual({})
    const body = {
        direction: '',
        fulcrumNo: null,
        size: null,
        unitChannelNo: null,
        std3300Parameters: [
            {
                slot: 1,
                flags: 0,
                typeId: 2,
                dimension: 0,
                levelsRaw: [1, 2],
                paramsRaw: [],
                channelMask: 1,
            },
        ],
        extension: {preserve: true},
    }
    expect(measurementConfigSchema.parse(body)).toEqual(body)
    expect(measurementConfigSchema.parse({special: body})).toEqual({special: body})
    const config = measurementConfigSchema.parse({standard: body})
    expectTypeOf(config.standard?.upperFreq).toEqualTypeOf<number | undefined>()
    expectTypeOf(config.standard?.fulcrumNo).toEqualTypeOf<number | null | undefined>()
})

test('не подменяет сетевые числовые поля строками и не обходит проверку через обёртку', () => {
    const body = {direction: 'Vert', fulcrumNo: 1, upperFreq: '1000'}
    expect(measurementConfigSchema.safeParse(body).success).toBe(false)
    expect(measurementConfigSchema.safeParse({standard: body}).success).toBe(false)
    expect(
        measureRouteItemSchema.safeParse({
            id: 1,
            enabled: true,
            sortOrder: 0,
            measurementConfig: {standard: body},
        }).success,
    ).toBe(false)
})
