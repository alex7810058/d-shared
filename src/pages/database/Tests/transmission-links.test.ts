import {expect, test} from 'vitest'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {appendItem} from '../utils/draft-add-item'
import {patchItem} from '../utils/draft-patch-item'
import {removeItem} from '../utils/draft-remove-item'
import {prepareDraft} from '../utils/draft-validation'
import {cancelShaftDraft, shaftCardOptions} from '../utils/shaft-card'
import {original} from './fixtures/middle-shaft'

const gear = {
    ...original.transmissions[0]!,
    type: 'gear',
    kind: 'gear',
    transmissionRatio: 'by_teeth',
    ratioSource: 'MasterSlave',
    drivingElement: '20',
    drivenElement: '40',
    numMaster: 20,
    numSlave: 40,
    ratio: '0.5',
}
const source: AggregateDraft = {...original, transmissions: [gear, original.transmissions[1]!]}
function edit(unit: AggregateDraft, key: string, value: string) {
    return patchItem(unit, 'transmissions', 't1', key, value)
}

test('повторная запись меняет числа зубьев и прямое отношение вместе с полями диагностики', () => {
    const changed = edit(edit(source, 'drivingElement', '30'), 'drivenElement', '60')
    expect.soft(prepareDraft(source, changed).transmissions[0]).toMatchObject({
        numMaster: 30,
        numSlave: 60,
        ratio: '0.5',
    })
    const direct = edit(edit(changed, 'transmissionRatio', 'direct'), 'ratio', '1.23456')
    const saved = prepareDraft(source, direct).transmissions[0]!
    expect.soft(saved).toMatchObject({ratioSource: 'Ratio', ratio: '1.23456'})
    const read = {...source, transmissions: [{...saved, ratioValue: 1.23456}]}
    const next = edit(read, 'ratio', '0.625')
    expect.soft(prepareDraft(read, next).transmissions[0]).toMatchObject({ratioValue: 0.625})
    expect(source.transmissions[0]).toEqual(gear)
})

test.each([
    ['belt', {diamMaster: 80, diamSlave: 160}, {diamMaster: 120, diamSlave: 160, ratio: '0.75'}],
    ['sleeve', {numTeeth: 80}, {numTeeth: 120, ratio: '1'}],
] as const)('обновляет ранее записанные параметры %s и смену типа', (type, fields, expected) => {
    const unit = {
        ...source,
        transmissions: [
            {...gear, type, kind: type, ...fields, drivingElement: '80', drivenElement: '160'},
        ],
    }
    const changed = edit(unit, 'drivingElement', '120')
    expect.soft(prepareDraft(unit, changed).transmissions[0]).toMatchObject(expected)
    const converted = prepareDraft(source, edit(source, 'type', type)).transmissions[0]!
    expect.soft(converted).toMatchObject({type, kind: type})
    expect.soft(converted).not.toHaveProperty('numMaster')
    expect.soft(converted).not.toHaveProperty('numSlave')
})

test('удаление и отмена правок вала не возвращают удалённую передачу', () => {
    const removed = removeItem(source, 'transmissions', 't1')
    expect.soft(removed.shafts[1]?.transmissionId).toBeFalsy()
    const result = cancelShaftDraft(removed, 's2', source.shafts[1]!)
    expect(result.shafts[1]).toMatchObject({
        drivingShaft: 's1',
        masterShaftId: 's1',
        transmission: null,
    })
    expect(result.shafts[1]?.transmissionId).toBeFalsy()
    expect(result.shafts[2]).toEqual(source.shafts[2])
})

test('отмена правок первого вала не забирает передачу, которую уже назначили другому', () => {
    const released = patchItem(source, 'shafts', 's2', 'transmission', null)
    const taken = patchItem(released, 'shafts', 's3', 'transmission', 't1')
    const result = cancelShaftDraft(taken, 's2', source.shafts[1]!)
    expect(result.shafts[1]?.transmission).toBeFalsy()
    expect(result.shafts[1]?.transmissionId).toBeFalsy()
    expect(result.transmissions[0]).toMatchObject({slave: 's3', slaveShaftId: 's3'})
})

test('список исключает служебную запись, чужой блок и передачи, занятые по любой из ссылок', () => {
    const unit = {
        ...source,
        shafts: [source.shafts[0]!, {id: 's2', block: 'b', transmissionId: 'alias'}],
        transmissions: [
            ...['__fp__', 'alias', 'free'].map((id) => ({id, block: 'b'})),
            {id: 'other', block: 'c'},
            {id: 'reverse', block: 'b', slave: {value: 's2'}},
            {id: 'native', block: 'b', slaveShaftId: 's2'},
        ],
    }
    const options = shaftCardOptions(unit, unit.shafts[0]!)
    expect(options.transmissions.map((entry) => entry.value)).toEqual(['', 'free'])
})

test('снятие ведущего вала освобождает его передачу и сохраняет другие пары', () => {
    const result = patchItem(source, 'shafts', 's2', 'drivingShaft', null)
    expect(result.shafts[1]).toMatchObject({
        drivingShaft: null,
        masterShaftId: null,
        transmission: null,
    })
    expect(result.shafts[1]?.transmissionId).toBeFalsy()
    expect(result.transmissions[0]).toMatchObject({
        master: '',
        slave: '',
        masterShaftId: null,
        slaveShaftId: null,
    })
    expect(result.transmissions[1]).toEqual(source.transmissions[1])
})

test('ПМИ B0145 и B0185. После удаления всех валов и передач доступны только два новых экземпляра', () => {
    let draft = source
    for (const shaft of source.shafts) draft = removeItem(draft, 'shafts', shaft.id)
    for (const item of source.transmissions) draft = removeItem(draft, 'transmissions', item.id)
    for (let i = 0; i < 2; i++) draft = appendItem(draft, 'transmissions', 'b')
    for (let i = 0; i < 3; i++) draft = appendItem(draft, 'shafts', 'b', source.shafts)
    const [first, second] = draft.transmissions.map((row) => row.id)
    const options = () =>
        shaftCardOptions(draft, draft.shafts[2]!).transmissions.map((row) => row.value)
    expect(first).not.toBe(second)
    expect(options()).toEqual(['', first, second])
    draft = patchItem(draft, 'shafts', draft.shafts[1]!.id, 'drivingShaft', draft.shafts[0]!.id)
    draft = patchItem(draft, 'shafts', draft.shafts[1]!.id, 'transmission', first)
    expect(options()).toEqual(['', second])
    draft = removeItem(draft, 'transmissions', first!)
    expect(options()).toEqual(['', second])
})

test('переназначение ведущего обновляет сохранённые списки ведомых при записи', () => {
    const unit = {
        ...source,
        shafts: source.shafts.map((s, i) => ({
            ...s,
            slaveShaftIds: i === 0 ? ['s2'] : i === 1 ? ['s3'] : [],
        })),
    }
    const draft = patchItem(unit, 'shafts', 's3', 'drivingShaft', 's1')
    const saved = prepareDraft(unit, draft)
    expect(saved.shafts.map((s) => s.slaveShaftIds)).toEqual([['s2', 's3'], [], []])
    const cancelled = cancelShaftDraft(draft, 's3', unit.shafts[2]!)
    expect(prepareDraft(unit, cancelled)).toEqual(unit)
})

test('снятие передачи освобождает ведомый вал, указанный только в полях диагностики передачи', () => {
    const unit = {
        ...source,
        transmissions: [{id: 't1', block: 'b', masterShaftId: 's1', slaveShaftId: 's2'}],
    }
    const draft = patchItem(unit, 'shafts', 's2', 'transmission', null)
    expect(draft.transmissions[0]?.slaveShaftId).toBeFalsy()
    expect(shaftCardOptions(draft, draft.shafts[2]!).transmissions.map((t) => t.value)).toEqual([
        '',
        't1',
    ])
})
