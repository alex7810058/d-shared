import {expect, test} from 'vitest'

import type {AggregateConfiguration} from '@/entities/aggregate'
import {
    currentSchemeTarget,
    snapshotSchemeTarget,
} from '@/entities/diagnosis/utils/current-scheme-target'

const shaft = {id: 's', number: 1}
const wheel = {id: 'w', shaft: 's', type: 'wheel', rawTargetNo: 1}
const anchor = {id: 'a', shaftId: 's', kind: 'anchor', rawTargetNo: 0}
const unit: AggregateConfiguration = {
    id: 1,
    deleted_at: null,
    name: 'Агрегат',
    blocks: [],
    fulcrums: [{id: 'f', shaft: 's'}],
    shafts: [shaft],
    transmissions: [],
    supplements: [wheel, anchor],
    bearings: [
        {id: 'r', fulcrum: 'f', kind: 'rolling', rawTargetNo: 1},
        {id: 'b', fulcrumId: 'f', kind: 'slide', rawTargetNo: 0},
    ],
}

test('класс подшипника и довеска проверяется после поиска по номеру среди всех деталей', () => {
    expect(snapshotSchemeTarget(unit, 'f', 1, 0)).toBeUndefined()
    expect(snapshotSchemeTarget(unit, 'f', 2, 0)).toEqual({kind: 'fulcrum', id: 'f'})
    expect(snapshotSchemeTarget(unit, 'f', 9, 0)).toBeUndefined()
    expect(snapshotSchemeTarget(unit, 'f', 9, 1)).toEqual({kind: 'supplement', id: 'w'})
    const target = {
        targetEntryNo: 10,
        targetNo: 0,
        pointNo: 1,
        objectOffset: 32,
        elementNumber: 0,
        blockNumber: 0,
        shaftPosition: 0,
    }
    const config = {
        uid: 1,
        blocks: [{blockNumber: 0, firstShaft: 0}],
        diagnosticStates: [],
        targetObjects: [target],
    }
    const expected = {kind: 'supplement', id: 'a'}
    expect(currentSchemeTarget(target, config, unit)).toEqual(expected)
    expect(snapshotSchemeTarget(unit, 'f', 10, 0)).toEqual(expected)
})

test('позиция без номера однозначна только у единственного довеска', () => {
    const only = {id: 'w', shaft: {value: 's'}, type: 'wheel'}
    const find = (supplements: unknown[]) => snapshotSchemeTarget({...unit, supplements}, 'f', 8, 0)
    expect(find([only])).toEqual({kind: 'supplement', id: 'w'})
    expect(find([only, anchor])).toBeUndefined()
    expect(find([anchor, {...wheel, rawTargetNo: 0}])).toBeUndefined()
    expect(find([anchor, {...wheel, rawTargetNo: 2}])).toBeUndefined()
    expect(find([anchor, {...wheel, id: 'a'}])).toBeUndefined()
    expect(find([anchor, {...wheel, id: 'a', shaft: 'other'}])).toBeUndefined()
})

const shafts = [
    {id: 's1', transmission: 't1'},
    {id: 's2', transmissionId: 't2'},
    {id: 's3', transmission: 't3'},
]
const transmissions = [
    {id: 't1', master: 's', slave: 's1', type: 'gear'},
    {id: 't2', masterShaftId: 's', slaveShaftId: 's2', kind: 'sleeve'},
    {id: 't3', master: {value: 's'}, slave: 's3', type: 'gear'},
]
const ordered = {
    ...unit,
    shafts: [{...shaft, slaveShaftIds: ['s3', 's2', 's1']}, ...shafts],
    transmissions,
}

test('исходящие передачи нумеруются по ведомым валам отдельно для каждого класса', () => {
    expect(snapshotSchemeTarget(ordered, 'f', 6, 1)?.id).toBe('t3')
    expect(snapshotSchemeTarget(ordered, 'f', 6, 2)?.id).toBe('t1')
    expect(snapshotSchemeTarget(ordered, 'f', 5, 2)?.id).toBe('t2')
    const incoming = {...ordered, fulcrums: [{id: 'f', shaftId: 's2'}]}
    expect(snapshotSchemeTarget(incoming, 'f', 7, 0)?.id).toBe('t2')
    const unordered = {...ordered, shafts: [shaft, ...shafts]}
    expect(snapshotSchemeTarget(unordered, 'f', 6, 1)).toBeUndefined()
    expect(snapshotSchemeTarget(unordered, 'f', 7, 1)?.id).toBe('t2')
})

test('не ставит метку при противоречии в порядке, ссылках или идентификаторах', () => {
    for (const slaveShaftIds of [
        ['s1', 's1', 's3'],
        ['s1', 's3'],
        ['s1', 's2', 'other'],
    ]) {
        const invalid = {...ordered, shafts: [{...shaft, slaveShaftIds}, ...shafts]}
        expect(snapshotSchemeTarget(invalid, 'f', 6, 1)).toBeUndefined()
    }
    const duplicate = {...ordered, transmissions: [...transmissions, {id: 't2'}]}
    expect(snapshotSchemeTarget(duplicate, 'f', 7, 1)).toBeUndefined()
    const conflict = {...ordered, fulcrums: [{id: 'f', shaft: 's1', shaftId: 's2'}]}
    expect(snapshotSchemeTarget(conflict, 'f', 6, 0)).toBeUndefined()
})
