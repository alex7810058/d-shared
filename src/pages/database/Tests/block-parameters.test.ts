import {expect, test} from 'vitest'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {fromStandard, toStandard} from '../api/standard-draft'
import {patchItem} from '../utils/draft-patch-item'
import {draftForCheck, prepareDraft} from '../utils/draft-validation'
import {applySupplement} from '../utils/supplement'
import {editorCard} from './fixtures/etalon-editor'

const ref = {id: 'b', number: 1, type: 1, btwRepair: 9000, foMin: 23, foMax: 26}
const canonical = {id: 'b', blockNumber: 1, type: 1, btwRepair: 9000, foMin: 23, foMax: 26}
const legacy = {
    id: 'b',
    blockNumber: '1',
    type: {value: 'motor-async', label: 'Двигатель асинхронный'},
    maintenancePeriod: '9000',
    lowerBound: '23.0',
    upperBound: '26',
}

function parse(block: Record<string, unknown>) {
    return aggregateDraftApi.parse(
        [
            {
                id: 7,
                name: 'Эл.деф.ПС',
                deleted_at: null,
                blocks: [block],
                shafts: [],
                fulcrums: [],
                transmissions: [],
            },
        ],
        7,
    )
}

test.each([
    ref,
    legacy,
    {...ref, ...legacy},
    {...legacy, number: '+1', btwRepair: null, foMin: '2.3e1', foMax: ' 26. '},
])('номер Ref не сдвигается, проверка и запись эталона и машины совпадают %#', (input) => {
    const card = editorCard()
    Object.assign(card.snapshot.configuration, {blocks: [input]})
    const standard = fromStandard(card)
    const working = parse(input)
    expect(standard.blocks).toEqual([canonical])
    expect(working.blocks).toEqual(standard.blocks)
    expect(toStandard(card, standard, card.snapshot.images)).not.toHaveProperty('configuration')
    const edit = (unit: typeof working) => patchItem(unit, 'blocks', 'b', 'btwRepair', '7800')
    const expected = [{...canonical, btwRepair: 7800}]
    const saved = prepareDraft(standard, edit(standard))
    expect(toStandard(card, saved, card.snapshot.images).configuration?.blocks).toEqual(expected)
    expect(prepareDraft(working, edit(working)).blocks).toEqual(expected)
    expect(draftForCheck(edit(working)).blocks).toEqual(expected)
    expect(draftForCheck(edit(standard)).blocks).toEqual(expected)
})

test('исходные нули остаются при правке имени, явный сброс удаляет диапазон', () => {
    const zero = {...canonical, foMin: 0, foMax: 0}
    const unit = parse(zero)
    const renamed = patchItem(unit, 'blocks', 'b', 'name', 'Мотор')
    expect(prepareDraft(unit, renamed).blocks).toEqual([{...zero, name: 'Мотор'}])
    const original = parse({...ref, ...legacy})
    const lower = patchItem(original, 'blocks', 'b', 'foMin', '0')
    const cleared = patchItem(lower, 'blocks', 'b', 'foMax', '0')
    const expected = [{id: 'b', blockNumber: 1, type: 1, btwRepair: 9000}]
    expect(prepareDraft(original, cleared).blocks).toEqual(expected)
    expect(draftForCheck(cleared).blocks).toEqual(expected)
})

test.each([
    ['number', 'blockNumber', 4],
    ['maintenancePeriod', 'btwRepair', 1000],
    ['lowerBound', 'foMin', 22],
    ['upperBound', 'foMax', 25],
] as const)('расхождение %s не скрывается при записи до явной правки', (alias, key, value) => {
    const unit = parse({...canonical, [alias]: value})
    expect(unit.blocks[0]).toHaveProperty(alias, value)
    expect(() => prepareDraft(unit, unit)).toThrow(/разные значения/)
    const edited = patchItem(unit, 'blocks', 'b', key, String(value))
    expect(prepareDraft(unit, edited).blocks).toEqual([{...canonical, [key]: value}])
})

test('не округляет числовую строку за пределами безопасных целых', () => {
    const unit = parse({...ref, number: '9007199254740993'})
    expect(unit.blocks[0]?.blockNumber).toBe('9007199254740993')
})

test('выбор «Тип неизвестен» в якоре сбрасывает тип двигателя, незнакомый код сохраняется', () => {
    const anchor = {id: 'anchor', type: 'anchor', kind: 'unknown'}
    for (const [type, expected] of [
        [1, 0],
        [98, 98],
    ] as const) {
        const unit = parse({...ref, type})
        const result = applySupplement(unit, unit.blocks[0], [], anchor)
        expect(result.blocks[0]?.type).toBe(expected)
    }
})

test('сохраняет тип 0, неизвестный код, дополнительные поля старого типа и раздельные единицы', () => {
    for (const type of [0, 98, 'future-model', {value: 'pump', label: 'Насос', series: 4}]) {
        const input = {...canonical, type, maxVibration: '7.5', maxSpeed: 3}
        const unit = parse(input)
        expect(prepareDraft(unit, unit).blocks).toEqual([input])
    }
})
