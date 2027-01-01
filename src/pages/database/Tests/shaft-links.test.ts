import {expect, test} from 'vitest'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {appendItem} from '../utils/draft-add-item'
import {patchItem} from '../utils/draft-patch-item'
import {missingTransmissionWarning, prepareDraft} from '../utils/draft-validation'
import {shaftCardOptions} from '../utils/shaft-card'

const base: AggregateDraft = {
    id: 12,
    deleted_at: null,
    name: 'Насос',
    blocks: [{id: 'b', name: 'Блок', first_shaft: '1', first_fulcrum: '1'}],
    shafts: [
        {id: 'sh1', block: 'b', number: '1'},
        {id: 'sh2', block: 'b', number: '2'},
    ],
    fulcrums: [],
    transmissions: [],
}

test('после редактирования эталона границы передаются один раз, параметры передачи синхронизированы', () => {
    const saved = {
        ...base,
        blocks: [{id: 'b', lowerBound: '40', upperBound: '50', foMin: 40, foMax: 50}],
        transmissions: [{id: 't', transmissionRatio: 'direct', ratio: '1', ratioValue: 1}],
    }
    const changed = patchItem(
        patchItem(saved, 'blocks', 'b', 'lowerBound', '45'),
        'transmissions',
        't',
        'ratio',
        '2',
    )
    const draft = prepareDraft(saved, changed)
    expect(draft.blocks).toEqual([{id: 'b', foMin: 45, foMax: 50}])
    expect(draft.transmissions[0]?.ratioValue).toBe(2)
    expect(prepareDraft(saved, saved)).toEqual({
        ...saved,
        blocks: [{id: 'b', foMin: 40, foMax: 50}],
    })
})

test('новый вал не получает ведущий вал автоматически', () => {
    const source = {
        ...base,
        blocks: [
            {...base.blocks[0]!, first_shaft: '3'},
            {id: 'c', name: 'Первый блок', first_shaft: '1', first_fulcrum: '1'},
        ],
        shafts: [...base.shafts].reverse().map((row) => ({...row, block: 'c'})),
    }
    const added = appendItem(source, 'shafts', 'b')
    expect(added.shafts.at(-1)).toMatchObject({number: '3', drivingShaft: null})
    expect(added.shafts.at(-1)?.transmission).toBeFalsy()
    expect(added.shafts.slice(0, -1)).toEqual(source.shafts)
})

test('первый вал нового блока не получает ведущий вал другого блока', () => {
    const source = {
        ...base,
        shafts: [base.shafts[0]!],
        blocks: [
            ...base.blocks,
            {id: 'c', name: 'Новый блок', first_shaft: '2', first_fulcrum: '1'},
        ],
    }
    expect(appendItem(source, 'shafts', 'c').shafts.at(-1)).toMatchObject({
        block: 'c',
        number: '2',
        drivingShaft: null,
    })
})

test.each([1, 5])(
    'при начальном номере %i и отсутствии предыдущего вала связь остаётся пустой',
    (first) => {
        const source = {
            ...base,
            blocks: [{...base.blocks[0]!, first_shaft: String(first)}],
            shafts: [],
        }
        expect(appendItem(source, 'shafts', 'b').shafts.at(-1)?.drivingShaft).toBeFalsy()
    },
)

test('служебный маркер не предлагается как ведущий вал', () => {
    const source = {
        ...base,
        blocks: [{...base.blocks[0]!, first_shaft: '2'}],
        shafts: [{id: '__fp__', number: '1'}],
    }
    expect(appendItem(source, 'shafts', 'b').shafts.at(-1)?.drivingShaft).toBeFalsy()
})

test('ручная очистка предложенного ведущего вала сохраняется без повторной подстановки', () => {
    const added = appendItem(base, 'shafts', 'b')
    const shaft = added.shafts.at(-1)!
    expect(shaft.drivingShaft).toBeNull()
    const linked = patchItem(added, 'shafts', shaft.id, 'drivingShaft', 'sh2')
    const cleared = patchItem(linked, 'shafts', shaft.id, 'drivingShaft', null)
    expect(prepareDraft(base, cleared).shafts.at(-1)?.drivingShaft).toBeNull()
})

test('при неоднозначном предыдущем номере ведущий вал не подставляется', () => {
    const source = {
        ...base,
        blocks: [
            {...base.blocks[0]!, first_shaft: '2'},
            {id: 'c', name: 'Другой блок'},
        ],
        shafts: [
            {id: 's1', block: 'c', number: '1'},
            {id: 's2', block: 'c', number: '1'},
        ],
    }
    expect(appendItem(source, 'shafts', 'b').shafts.at(-1)?.drivingShaft).toBeFalsy()
})

test('предупреждение перечисляет все неполные связи и пропускает служебную запись', () => {
    const shafts = [
        {id: 'sh1', number: 1},
        {id: 'sh2', number: '2', masterShaftId: 'sh1', transmissionId: 't1'},
        {id: 'sh3', number: '3', drivingShaft: {value: 'sh2'}, transmission: null},
        {id: 'sh4', number: '4', masterShaftId: 'sh1', transmissionId: null},
        {id: '__fp__', drivingShaft: 'sh2'},
    ]
    expect(missingTransmissionWarning(shafts.slice(0, 2))).toBeUndefined()
    expect(missingTransmissionWarning(shafts)).toBe(
        'Конфигурация сохранена. Нет передачи с ведущего вала 2 для вала 3. Нет передачи с ведущего вала 1 для вала 4.',
    )
})

test('ведущий вал без передачи проходит подготовку к записи', () => {
    const draft = patchItem(base, 'shafts', 'sh2', 'drivingShaft', 'sh1')
    expect(prepareDraft(base, draft).shafts[1]).toMatchObject({drivingShaft: 'sh1'})
    expect(draft.transmissions).toEqual([])
})

test('снятие передачи сохраняет ведущий вал и освобождает обратные ссылки', () => {
    const source = {
        ...base,
        shafts: [base.shafts[0]!, {...base.shafts[1]!, drivingShaft: 'sh1', transmission: 't'}],
        transmissions: [
            {id: 't', block: 'b', name: 'Передача', ratio: '1', master: 'sh1', slave: 'sh2'},
        ],
    }
    const without = prepareDraft(source, patchItem(source, 'shafts', 'sh2', 'transmission', null))
    expect(without.shafts[1]).toMatchObject({drivingShaft: 'sh1', transmission: null})
    expect(without.transmissions[0]).toMatchObject({master: '', slave: ''})
    const restored = prepareDraft(without, patchItem(without, 'shafts', 'sh2', 'transmission', 't'))
    expect(restored.transmissions[0]).toMatchObject({master: 'sh1', slave: 'sh2'})
})

test('передача без ведущего вала не блокирует подготовку', () => {
    const draft = patchItem(base, 'shafts', 'sh2', 'transmission', 't')
    expect(prepareDraft(base, draft).shafts[1]?.transmission).toBe('t')
})

test.each(['sh2', 'missing', '__fp__'])(
    'сохраняет незавершённую ссылку на ведущий вал %s в черновике',
    (driving) => {
        const source = {...base, shafts: [...base.shafts, {id: '__fp__'}]}
        const draft = patchItem(source, 'shafts', 'sh2', 'drivingShaft', driving)
        expect(prepareDraft(source, draft).shafts[1]?.drivingShaft).toBe(driving)
    },
)

test('неизвестное название режима не скрывает корректный код вала', () => {
    const item = {...base.shafts[0]!, calculationMode: 'unknown', sfMode: 2}
    expect(shaftCardOptions(base, item).calculationMode).toBe('with_supports')
})

test('цикл связей без передач не блокирует подготовку', () => {
    const draft = {
        ...base,
        shafts: base.shafts.map((row, index) => ({...row, drivingShaft: index ? 'sh1' : 'sh2'})),
    }
    expect(prepareDraft(base, draft).shafts.map((s) => s.drivingShaft)).toEqual(['sh2', 'sh1'])
})

test.each([
    ['without_supports', 0],
    ['with_shafts', 1],
    ['with_supports', 2],
] as const)(
    'смена режима на %s обновляет прежний код диагностики у рабочего вала и эталона R13',
    (mode, code) => {
        const current = {...base, shafts: [{id: 's', block: 'b', sfMode: (code + 1) % 3}]}
        const changed = patchItem(current, 'shafts', 's', 'calculationMode', mode)
        expect(prepareDraft(current, changed).shafts[0]?.sfMode).toBe(code)
        expect(prepareDraft(current, current)).toEqual(current)
        const plain = patchItem(base, 'shafts', 'sh1', 'calculationMode', mode)
        expect(prepareDraft(base, plain).shafts[0]).not.toHaveProperty('sfMode')
    },
)
