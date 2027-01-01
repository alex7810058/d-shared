import {expect, test} from 'vitest'

import {parseFulcrumNumbers} from '../utils/standard-preview'
import {unitWithoutNumbers} from './fulcrum-fixture'

test('использует сохранённые номера маркера, а не порядок опор', () => {
    const unit = structuredClone(unitWithoutNumbers)
    unit.shafts[1] = {
        id: '__fp__',
        _fulcrum_placements: {fsp03d_f1: {number: '15'}, fsp03d_f2: {number: '16'}},
    } as (typeof unit.shafts)[number]
    expect(parseFulcrumNumbers([unit], 1356)).toEqual([15, 16])
})

test('не достраивает частичную нумерацию и не скрывает дубликаты', () => {
    const partial = {
        ...unitWithoutNumbers,
        fulcrums: [
            {...unitWithoutNumbers.fulcrums[0], number: '4'},
            unitWithoutNumbers.fulcrums[1],
        ],
    }
    expect(() => parseFulcrumNumbers([partial], 1356)).toThrow('Номера заданы только части опор')
    const duplicate = {
        ...unitWithoutNumbers,
        fulcrums: unitWithoutNumbers.fulcrums.map((f) => ({...f, number: '4'})),
    }
    expect(() => parseFulcrumNumbers([duplicate], 1356)).toThrow('Номера опор пересекаются')
})

test('принимает JSON-поля и отвергает конфликт маркера', () => {
    const unit = {
        ...unitWithoutNumbers,
        blocks: JSON.stringify(unitWithoutNumbers.blocks),
        shafts: JSON.stringify(unitWithoutNumbers.shafts),
        fulcrums: JSON.stringify(unitWithoutNumbers.fulcrums),
    }
    expect(parseFulcrumNumbers([unit], 1356)).toEqual([1, 2])
    const conflict = {
        ...unitWithoutNumbers,
        shafts: [
            {id: 'fsp03d_shaft_1', block: 'fsp03d_block_1'},
            {id: '__fp__', _fulcrum_placements: {fsp03d_f1: {number: '8'}}},
        ],
        fulcrums: unitWithoutNumbers.fulcrums.map((f, i) => ({...f, number: String(i + 1)})),
    }
    expect(() => parseFulcrumNumbers([conflict], 1356)).toThrow('Конфликт номеров опоры')
})

test('сохраняет связь id с номером и разрывы между блоками', async () => {
    const {resolveAggregateFulcrums} = await import('../utils/fulcrum-numbering')
    const unit = {
        id: 9,
        blocks: [
            {id: 'a', first_fulcrum: '1'},
            {id: 'b', first_fulcrum: '12'},
        ],
        shafts: [
            {id: 'sa', block: 'a'},
            {id: 'sb', block: 'b'},
        ],
        fulcrums: [
            {id: 'f1', shaft: 'sa'},
            {id: 'f2', shaft: 'sa'},
            {id: 'f3', shaft: 'sb'},
        ],
    }
    expect(resolveAggregateFulcrums([unit], 9)).toEqual({
        uid: 9,
        fulcrumNumbers: [1, 2, 12],
        fulcrums: [
            {fulcrumId: 'f1', blockId: 'a', number: 1, source: 'blocks.first_fulcrum+order'},
            {fulcrumId: 'f2', blockId: 'a', number: 2, source: 'blocks.first_fulcrum+order'},
            {fulcrumId: 'f3', blockId: 'b', number: 12, source: 'blocks.first_fulcrum+order'},
        ],
    })
    expect(() => resolveAggregateFulcrums([unit, unit], 9)).toThrow('неоднозначен')
})

test('не подставляет номер, если начало блока не задано', () => {
    expect(() =>
        parseFulcrumNumbers([{...unitWithoutNumbers, blocks: [{id: 'fsp03d_block_1'}]}], 1356),
    ).toThrow('первый номер')
})

test.each(['', undefined, {value: ''}])(
    'определяет номер опоры непосредственно в блоке без вала: %j',
    (shaft) => {
        const unit = {
            id: 9,
            blocks: [{id: 'block', first_fulcrum: '4'}],
            shafts: [],
            fulcrums: [{id: 'unlinked', block: 'block', shaft}],
        }
        expect(parseFulcrumNumbers([unit], 9)).toEqual([4])
    },
)

test('не скрывает ссылку опоры на отсутствующий вал даже при заданном блоке', () => {
    const unit = {
        id: 9,
        blocks: [{id: 'block', first_fulcrum: '1'}],
        shafts: [],
        fulcrums: [{id: 'broken', block: 'block', shaft: 'removed', number: 1}],
    }
    expect(() => parseFulcrumNumbers([unit], 9)).toThrow(
        'Не найден вал опоры №1. Проверьте её привязку к валу в конфигурации агрегата.',
    )
    expect(() =>
        parseFulcrumNumbers([{...unit, fulcrums: [{id: 'unlinked', shaft: ''}]}], 9),
    ).toThrow('Не найден блок опоры')
})
