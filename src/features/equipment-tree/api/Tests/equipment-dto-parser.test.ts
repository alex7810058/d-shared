import {expect, test} from 'vitest'

import {parseUnitList, parseUnitPlacementList} from '../equipment-dto-parser'

test('не проверяет вложенные данные удалённого агрегата в рабочем дереве', () => {
    expect(
        parseUnitList([{...unitFixture, deleted_at: '2026-10-28', blocks: [{id: 'b1'}]}]),
    ).toEqual([])
})
import {unitFixture, placementFixture} from './__fixtures__/equipment'

test('сохраняет восстановленные и неполные карточки ДС без подстановки рабочих связей', () => {
    const restored = {
        id: 'ds',
        name: 'Муфта',
        block: 'b1',
        number: 1,
        diag_state_id: '624',
        fulcrums: ['f2', 'f3'],
        fulcrum_ids: ['f2', 'f3'],
        nativeWorkingDsId: 'ds',
        processorSourceId: 29,
        processorSourceSha256: 'A'.repeat(64),
    }
    const possible_defects = [
        restored,
        {id: 'other', name: restored.name, fulcrum_ids: ['f3', 'f2']},
        {id: 'removed', name: restored.name, nativeAssignmentRemoved: true},
    ]
    expect(parseUnitList([{...unitFixture, possible_defects}])[0]?.possible_defects).toEqual(
        possible_defects,
    )
})

test('сохраняет исходные поля опоры и модели подшипника, включая конфликт ссылок', () => {
    const bearings = [
        {id: 'old', kind: 'rolling', fulcrumId: 'f1', ciid: '3636', cid: 'catalog'},
        {id: 'new', kind: 'slide', fulcrum: 'f2', catalogItemId: '7'},
        {id: 'conflict', kind: 'slide', fulcrum: 'f2', fulcrumId: 'f3', catalogItemId: 9},
    ]
    expect(parseUnitList([{...unitFixture, bearings}])[0]?.bearings).toEqual(bearings)
})

test('принимает числовые параметры блока машины и эталона Ref', () => {
    const fields = {first_shaft: 1, first_fulcrum: 1, btwRepair: 9000, foMin: 0, foMax: 0}
    const blocks = [
        {id: 'b1', name: 'Двигатель', placement: {}, ...fields, number: 1, type: 1},
        {id: 'b2', name: 'Насос', placement: {}, ...fields, blockNumber: 2, type: 6},
    ]
    expect(parseUnitList([{...unitFixture, blocks}])[0]?.blocks).toEqual(blocks)
})

test('принимает числовой номер опоры, возвращаемый API R2', () => {
    const unit = {
        ...unitFixture,
        fulcrums: [
            {
                id: 'f1',
                name: 'Опора',
                shaft: 's1',
                axialSensitivity: 0,
                verticalSensitivity: 0,
                horizontalSensitivity: 0,
                number: 999,
            },
        ],
    }
    expect(parseUnitList([unit])[0]?.fulcrums[0]?.number).toBe(999)
})

test('принимает nullable-поля реальных ответов и сохраняет конфигурацию', () => {
    const units = parseUnitList([unitFixture])
    expect(units[0]?.placement_id).toBeNull()
    expect(units[0]?.blocks[0]?.lowerBound).toBe('0')
    expect(units[0]?.statusType).toBeUndefined()
    expect(parseUnitPlacementList([placementFixture])[0]?.parent_id).toBeNull()
})
test('принимает старые строки без назначенного индекса порядка', () => {
    expect(parseUnitList([{...unitFixture, order_index: null}])[0]?.order_index).toBeNull()
    expect(
        parseUnitPlacementList([{...placementFixture, order_index: null}])[0]?.order_index,
    ).toBeNull()
})

test('не принимает неверные ID, null вместо массива и некорректные вложенные поля', () => {
    expect(() => parseUnitList([{...unitFixture, id: '5'}])).toThrow(/unit\[0\].id/)
    expect(() => parseUnitList([{...unitFixture, bearings: null}])).toThrow(/bearings/)
    expect(() =>
        parseUnitList([{...unitFixture, blocks: [{...unitFixture.blocks[0], lowerBound: false}]}]),
    ).toThrow(/lowerBound/)
    expect(() => parseUnitPlacementList([{...placementFixture, parent_id: false}])).toThrow(
        /parent_id/,
    )
    expect(() => parseUnitList([{...unitFixture, order_index: undefined}])).toThrow(/order_index/)
})

test('сохраняет неизвестные поля на всех уровнях и поддерживает обе обёртки списка', () => {
    const unit = {
        ...unitFixture,
        extension: {version: 2},
        blocks: [{...unitFixture.blocks[0], futureField: {enabled: true}}],
    }
    expect(parseUnitList({rows: [unit]})[0]).toMatchObject(unit)
    expect(parseUnitList({data: [unit]})[0]).toMatchObject(unit)
    expect(parseUnitPlacementList({rows: [placementFixture]})).toEqual([placementFixture])
})

test('принимает числовой номер опоры из ответа API', () => {
    const unit = {
        ...unitFixture,
        fulcrums: [
            {
                id: '1',
                name: 'Опора',
                shaft: '1',
                axialSensitivity: '0',
                verticalSensitivity: '0',
                horizontalSensitivity: '0',
                number: 8,
            },
        ],
    }
    expect(parseUnitList([unit])[0]?.fulcrums[0]?.number).toBe(8)
})
