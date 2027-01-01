import {renderHook} from '@testing-library/react'
import {expect, test} from 'vitest'

import {useDraftAdditions} from '../hooks/useDraftAdditions'
import {withFulcrumSchemePlacement} from '../utils/aggregate-schemes'
import {appendItem} from '../utils/draft-add-item'
import {patchItem, restoreFulcrumCard} from '../utils/draft-patch-item'
import {removeBlock} from '../utils/draft-remove-block'
import {removeItem} from '../utils/draft-remove-item'
import {prepareDraft} from '../utils/draft-validation'
import {cancelNewShaft, cancelShaftDraft} from '../utils/shaft-card'

const unit = {
    id: 12,
    name: 'Редуктор',
    deleted_at: null,
    blocks: [{id: 'b'}],
    shafts: [
        {id: 's1', block: 'b', slaveShaftIds: ['s2', 's3']},
        {id: 's2', block: 'b', masterShaftId: 's1', transmissionId: 't1'},
        {id: 's3', block: 'b', masterShaftId: 's2', transmissionId: 't2'},
    ],
    transmissions: [
        {id: 't1', masterShaftId: 's1', slaveShaftId: 's2'},
        {id: 't2', masterShaftId: 's2', slaveShaftId: 's3'},
        {id: 't3', masterShaftId: 's1', slaveShaftId: 's3'},
    ],
    fulcrums: [{id: 'f2', shaft: 's2'}],
}

test('после снятия и удаления вала отмена правок опоры сохраняет её блок', () => {
    const detached = patchItem(unit, 'fulcrums', 'f2', 'shaft', '')
    const draft = removeItem(detached, 'shafts', 's2')
    const restored = restoreFulcrumCard(draft, draft.fulcrums[0]!, unit.fulcrums[0]!)
    expect(restored).toEqual({id: 'f2', block: 'b', shaft: ''})
})

test('удаление вала снимает связи диагностики и сохраняет незатронутую передачу', () => {
    const result = removeItem(unit, 'shafts', 's2')
    expect(result.shafts.map((row) => row.id)).toEqual(['s1', 's3'])
    expect(result.shafts[0]?.slaveShaftIds).toEqual(['s3'])
    expect(result.shafts[1]?.masterShaftId).toBeFalsy()
    expect(result.shafts[1]?.transmissionId).toBeFalsy()
    expect(result.transmissions.map((row) => row.id)).toEqual(['t1', 't2', 't3'])
    for (const row of result.transmissions.slice(0, 2)) {
        expect(row.masterShaftId).toBeFalsy()
        expect(row.slaveShaftId).toBeFalsy()
    }
    expect(result.transmissions[2]).toEqual(unit.transmissions[2])
    expect(unit.shafts[0]?.slaveShaftIds).toEqual(['s2', 's3'])
})

test('переназначение передачи между соседями до удаления среднего вала сохраняется', () => {
    const saved = {
        ...unit,
        shafts: [
            {id: 's1', block: 'b'},
            unit.shafts[1]!,
            {...unit.shafts[2]!, drivingShaft: 's2', transmission: 't2'},
        ],
        transmissions: [
            unit.transmissions[0]!,
            {...unit.transmissions[1]!, master: 's2', slave: 's3'},
        ],
    }
    const changed = patchItem(saved, 'shafts', 's3', 'drivingShaft', 's1')
    const result = prepareDraft(saved, removeItem(changed, 'shafts', 's2'))
    expect(result.shafts[1]).toMatchObject({drivingShaft: 's1', transmission: 't2'})
    expect(result.transmissions[1]).toMatchObject({master: 's1', slave: 's3'})
    expect(result.shafts[1]?.masterShaftId).not.toBe('s2')
    expect(result.transmissions[1]?.masterShaftId).not.toBe('s2')
})

test('отмена выбора нового ведущего после удаления старого оставляет вал без связи', () => {
    const snapshot = {...unit.shafts[2]!, drivingShaft: 's2', transmission: 't2'}
    const draft = removeItem(
        {...unit, shafts: [...unit.shafts.slice(0, 2), snapshot]},
        'shafts',
        's2',
    )
    const changed = patchItem(draft, 'shafts', 's3', 'drivingShaft', 's1')
    const result = cancelShaftDraft(changed, 's3', snapshot)
    expect(result?.shafts[1]).toMatchObject({drivingShaft: null, transmission: null})
})

test.each([
    ['name', 'Новое имя'],
    ['drivingShaft', 's1'],
] as const)(
    'отмена изменения %s сохраняет связь, записанную только в полях диагностики',
    (field, value) => {
        const changed = patchItem(unit, 'shafts', 's3', field, value)
        const result = cancelShaftDraft(changed, 's3', unit.shafts[2]!)
        expect(result?.shafts[2]).toMatchObject(unit.shafts[2]!)
    },
)

test('удаление блока учитывает привязку подшипника через fulcrumId', () => {
    const other = {id: 'p1', fulcrumId: 'f1'}
    const result = removeBlock(
        {
            ...unit,
            blocks: [...unit.blocks, {id: 'other'}],
            fulcrums: [
                {id: 'f1', block: 'other'},
                {id: 'f2', block: 'b'},
            ],
            bearings: [other, {id: 'p2', fulcrumId: 'f2'}],
        },
        'b',
    )
    expect(result.bearings).toEqual([other])
})

test('удаление вала учитывает подшипники с привязкой fulcrumId после переноса из эталона', () => {
    const neighbor = {id: 'p1', fulcrumId: 'f1'}
    const result = removeItem(
        {
            ...unit,
            fulcrums: [{id: 'f1', shaft: 's1'}, ...unit.fulcrums],
            bearings: [neighbor, {id: 'p2', fulcrumId: 'f2'}],
        },
        'shafts',
        's2',
    )
    expect(result.bearings).toEqual([neighbor])
})

test('удаление среднего вала убирает его довески и сохраняет довески соседних валов', () => {
    const first = {id: 'wheel1', shaftId: 's1', kind: 'wheel'}
    const last = {id: 'wheel3', shaft: 's3', type: 'wheel', nblades: '8'}
    const supplements = [
        first,
        {id: 'wheel2', shaftId: 's2', kind: 'wheel'},
        {id: 'hammers2', shaft: {value: 's2'}, type: 'hammers'},
        last,
    ]
    const result = removeItem({...unit, supplements}, 'shafts', 's2')
    expect(result.supplements).toEqual([first, last])
    expect(supplements).toHaveLength(4)
})

test('отмена нового вала сохраняет соседнюю передачу, назначения и независимые правки', () => {
    const saved = {
        ...unit,
        shafts: [
            unit.shafts[0]!,
            {...unit.shafts[1]!, drivingShaft: 's1', transmission: 't1'},
            unit.shafts[2]!,
        ],
        transmissions: [
            {...unit.transmissions[0]!, master: 's1', slave: 's2'},
            ...unit.transmissions.slice(1),
        ],
        fulcrums: [{id: 'f2', block: 'b', shaft: 's2', number: 2}],
        possible_defects: [{id: 'd', block: 'b', fulcrumIds: ['f2']}],
    }
    const added = appendItem(saved, 'shafts', 'b')
    const linked = patchItem(added, 'shafts', 's2', 'drivingShaft', 'sh1')
    const current = patchItem(linked, 'fulcrums', 'f2', 'name', 'Новое имя')
    const result = cancelNewShaft(
        {
            ...current,
            possible_defects: [{id: 'd', block: 'b', fulcrumIds: ['f2', added.fulcrums[1]!.id]}],
        },
        'sh1',
        added,
    )
    expect(result).toEqual(patchItem(saved, 'fulcrums', 'f2', 'name', 'Новое имя'))
})

test('при отмене нового вала не восстанавливает удалённый вал и не удаляет отдельную опору', () => {
    const added = appendItem(unit, 'shafts', 'b')
    const moved = patchItem(added, 'fulcrums', 'f2', 'shaft', 'sh1')
    const current = removeItem(moved, 'shafts', 's2')
    const result = cancelNewShaft(current, 'sh1', added)
    expect(result.fulcrums).toEqual([{id: 'f2', shaft: '', block: 'b'}])
})

test('после отмены первого добавления восстанавливает пустые списки и прежнюю опору дефекта', () => {
    const saved = {
        ...unit,
        bearings: null,
        fulcrums: [{id: 'f2', block: 'b', shaft: 's2', number: 2}],
        possible_defects: [{id: 'd', block: 'b', fulcrumIds: ['f2'], name: 'Износ на опоре 2'}],
    }
    const added = appendItem(saved, 'shafts', 'b')
    const point = added.fulcrums[1]!
    const current = {
        ...added,
        bearings: [{id: 'p', fulcrum: point.id}],
        supplements: [{id: 'w', shaft: 'sh1'}],
        possible_defects: [
            {id: 'd', block: 'b', fulcrumIds: [point.id], name: 'Износ на опоре ' + point.number},
        ],
    }
    expect(cancelNewShaft(current, 'sh1', added)).toEqual(saved)
})

test('отмена временного ведущего сохраняет старую пару в полях диагностики', () => {
    const added = appendItem(unit, 'shafts', 'b')
    const linked = patchItem(added, 'shafts', 's2', 'drivingShaft', 'sh1')
    expect(cancelNewShaft(linked, 'sh1', added)).toEqual(unit)
})

test('отмена второй временной опоры возвращает подпись первой опоры', () => {
    const saved = {
        ...unit,
        fulcrums: [{id: 'f2', block: 'b', shaft: 's2', number: 2}],
        possible_defects: [{id: 'd', block: 'b', fulcrumIds: ['f2'], name: 'Износ на опоре 2'}],
    }
    const added = appendItem(saved, 'shafts', 'b')
    const draft = {
        ...added,
        possible_defects: [
            {id: 'd', block: 'b', fulcrumIds: ['f2', added.fulcrums[1]!.id], name: 'Износ'},
        ],
    }
    expect(cancelNewShaft(draft, 'sh1', added)).toEqual(saved)
})

test('при отмене временной опоры удаляет только добавленную для неё разметку', () => {
    const added = appendItem(unit, 'shafts', 'b')
    const marked = withFulcrumSchemePlacement(added, added.fulcrums.at(-1)!.id, {
        functional: '1,2,3,4',
    })
    expect(cancelNewShaft(marked, 'sh1', added)).toEqual(unit)
    const both = withFulcrumSchemePlacement(marked, 'f2', {cinematic: '5,6,7,8'})
    expect(cancelNewShaft(both, 'sh1', added)).toEqual(
        withFulcrumSchemePlacement(unit, 'f2', {cinematic: '5,6,7,8'}),
    )
})

test('при отмене сохраняет порядок опор, независимую новую связь и правку имени дефекта', () => {
    const saved = {
        ...unit,
        fulcrums: ['f1', 'f2', 'f3'].map((id, i) => ({id, number: i + 1, block: 'b', shaft: 's1'})),
        possible_defects: [{id: 'd', block: 'b', name: 'Старое', fulcrumIds: ['f2', 'f1']}],
    }
    const added = appendItem(saved, 'shafts', 'b')
    const edited = {
        ...added,
        possible_defects: [
            {
                id: 'd',
                block: 'b',
                name: 'Новое',
                fulcrumIds: ['f1', added.fulcrums.at(-1)!.id, 'f3'],
            },
        ],
    }
    expect(cancelNewShaft(edited, 'sh1', added).possible_defects).toEqual([
        {id: 'd', block: 'b', name: 'Новое', fulcrumIds: ['f2', 'f1', 'f3']},
    ])
})

test('после отмены возвращает пустой массив разметки', () => {
    const saved = {
        ...unit,
        shafts: [...unit.shafts, {id: '__fp__', _fulcrum_placements: [], _texts: [{id: 't'}]}],
    }
    const added = appendItem(saved, 'shafts', 'b')
    const marked = withFulcrumSchemePlacement(added, added.fulcrums.at(-1)!.id, {
        functional: '1,2,3,4',
    })
    expect(cancelNewShaft(marked, 'sh1', added)).toEqual(saved)
})

test.each([2, 4])(
    'смена номера временной опоры с %i не дублирует суффикс названия при отмене',
    (number) => {
        const saved = {
            ...unit,
            fulcrums: [{id: 'f', number: 1, shaft: 's1', block: 'b'}],
            possible_defects: [{id: 'd', name: 'Износ на опоре 1', block: 'b', fulcrumIds: ['f']}],
        }
        const added = appendItem(saved, 'shafts', 'b')
        const id = added.fulcrums[1]!.id
        const assigned = {
            ...patchItem(added, 'fulcrums', id, 'number', String(number)),
            possible_defects: [
                {id: 'd', name: 'Износ на опоре ' + number, block: 'b', fulcrumIds: [id]},
            ],
        }
        const renumbered = patchItem(assigned, 'fulcrums', id, 'number', '9')
        expect(cancelNewShaft(renumbered, 'sh1', added)).toEqual(saved)
    },
)

test.each([
    ['sh1', 'sh2'],
    ['sh2', 'sh1'],
])('при отмене двух добавлений %s, %s возвращает исходное отсутствие разметки', (first, second) => {
    const {result} = renderHook(() => useDraftAdditions(0))
    const {remember, cancel} = result.current
    const a = appendItem(unit, 'shafts', 'b')
    remember(unit, a)
    const marked = withFulcrumSchemePlacement(a, a.fulcrums.at(-1)!.id, {functional: '1,2,3,4'})
    const b = appendItem(marked, 'shafts', 'b')
    remember(marked, b)
    const both = withFulcrumSchemePlacement(b, b.fulcrums.at(-1)!.id, {cinematic: '5,6,7,8'})
    const one = cancel(both, 'shafts', first)
    const placements = one.shafts.find((row) => row.id === '__fp__')?._fulcrum_placements
    expect(Object.keys(placements as object)).toEqual([
        second === 'sh1' ? a.fulcrums.at(-1)!.id : b.fulcrums.at(-1)!.id,
    ])
    expect(cancel(one, 'shafts', second)).toEqual(unit)
})
