import {expect, test} from 'vitest'

import {parseRoutes} from '../api/parsers'
import {
    emptyStd500Route,
    parseFulcrumNumbers,
    previewAggregateIdentity,
} from '../utils/standard-preview'
import {wireRoute} from './fixtures'
import {unitWithoutNumbers, unitWithNumbers} from './fulcrum-fixture'

test('восстанавливает отсутствующие номера через вал и first_fulcrum блока', () => {
    const source = structuredClone(unitWithoutNumbers)
    expect(parseFulcrumNumbers([source], 1356)).toEqual([1, 2])
    expect(source).toEqual(unitWithoutNumbers)
    expect(
        parseFulcrumNumbers(
            [{...source, blocks: [{id: 'fsp03d_block_1', first_fulcrum: '7'}]}],
            1356,
        ),
    ).toEqual([7, 8])
})

test('отклоняет частичную нумерацию и несовместимую структуру', () => {
    expect(() => parseFulcrumNumbers([{...unitWithoutNumbers, blocks: []}], 1356)).toThrow('опор')
    expect(() =>
        parseFulcrumNumbers(
            [
                {
                    ...unitWithoutNumbers,
                    fulcrums: [
                        {...unitWithoutNumbers.fulcrums[0], number: '2'},
                        unitWithoutNumbers.fulcrums[1],
                    ],
                },
            ],
            1356,
        ),
    ).toThrow('части опор')
})

test('создаёт только заголовок черновика, не генерируя функции на клиенте', () => {
    expect(emptyStd500Route(12, 17)).toMatchObject({id: -1, uid: 12, routeTypeId: 17, items: []})
})

test('сохраняет известное обозначение, без подстановки для пустого маршрута', () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    expect(previewAggregateIdentity(base)).toBe('')
    base.items[0]!.measurementConfig.standard!.legacyAggregateIdentity = 'REAL'
    expect(previewAggregateIdentity(base)).toBe('REAL')
    base.items.push(structuredClone(base.items[0]!))
    base.items[1]!.measurementConfig.standard!.legacyAggregateIdentity = 'OTHER'
    expect(() => previewAggregateIdentity(base)).toThrow('обозначения')
})

test('берёт фактические номера выбранного агрегата и отклоняет дубликаты', () => {
    expect(
        parseFulcrumNumbers([unitWithNumbers(13, [8]), unitWithNumbers(12, [3, 1])], 12),
    ).toEqual([1, 3])
    expect(() => parseFulcrumNumbers([unitWithNumbers(12, [3, 3])], 12)).toThrow('пересекаются')
    expect(() => parseFulcrumNumbers([unitWithNumbers(12, [])], 12)).toThrow('опор')
    expect(() => parseFulcrumNumbers([unitWithNumbers(13, [])], 12)).toThrow('Агрегат')
})
