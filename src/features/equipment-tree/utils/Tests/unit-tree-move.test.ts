import {expect, test} from 'vitest'

import {buildUnitTreeMove} from '../unit-tree-move'
import {parseEquipmentList} from '../utils'

const units = parseEquipmentList(
    [
        {id: 30, name: 'Третий', placement_id: 10, order_index: 2},
        {id: 5, name: 'Первый', placement_id: 10, order_index: 0},
        {id: 20, name: 'Второй', placement_id: 10, order_index: 1},
        {id: 40, name: 'Сосед', placement_id: 11, order_index: 0},
        {id: 50, name: 'Архив', placement_id: 11, order_index: 1, deleted_at: '2026-11-01'},
    ],
    'unit',
)

test('вставляет перед первым агрегатом и отправляет полный порядок папки', () => {
    expect(
        buildUnitTreeMove(
            units,
            {id: 'unit:30', parentId: 'placement:10'},
            {id: 'unit:5', position: 'before', placementNodeId: 'placement:10'},
        )?.request,
    ).toEqual({
        mode: 'modern-placement-explicit-order-v1',
        unitId: 30,
        targetPlacementId: 10,
        afterUnitId: null,
        explicitDestinationOrderAfter: [30, 5, 20],
    })
})

test('при сбросе на папку вставляет в начало и передаёт состав обеих папок', () => {
    expect(
        buildUnitTreeMove(
            units,
            {id: 'unit:20', parentId: 'placement:10'},
            {id: 'placement:11', position: 'first', placementNodeId: 'placement:11'},
        )?.request,
    ).toMatchObject({
        targetPlacementId: 11,
        afterUnitId: null,
        explicitDestinationOrderAfter: [20, 40],
        explicitSourceOrderAfter: [5, 30],
    })
})

test('при сбросе после последнего соседа вставляет в конец', () => {
    expect(
        buildUnitTreeMove(
            units,
            {id: 'unit:20', parentId: 'placement:10'},
            {id: 'unit:40', position: 'after', placementNodeId: 'placement:11'},
        )?.request,
    ).toMatchObject({
        targetPlacementId: 11,
        afterUnitId: 40,
        explicitDestinationOrderAfter: [40, 20],
    })
})

test('позволяет перенести единственный агрегат в пустую папку', () => {
    expect(
        buildUnitTreeMove(
            units,
            {id: 'unit:40', parentId: 'placement:11'},
            {id: 'placement:12', position: 'first', placementNodeId: 'placement:12'},
        )?.request,
    ).toMatchObject({
        targetPlacementId: 12,
        afterUnitId: null,
        explicitDestinationOrderAfter: [40],
        explicitSourceOrderAfter: [],
    })
})

test('отклоняет сброс, если исходный агрегат или выбранный сосед успел сменить папку', () => {
    const source = {id: 'unit:20', parentId: 'placement:10'}
    const target = {id: 'unit:40', position: 'after', placementNodeId: 'placement:11'} as const
    expect(buildUnitTreeMove(units, {...source, parentId: 'placement:12'}, target)).toBeNull()
    expect(
        buildUnitTreeMove(units, source, {...target, placementNodeId: 'placement:12'}),
    ).toBeNull()
})

test('при равных индексах сохраняет порядок, показанный до сброса', () => {
    const visible = units.filter((unit) => unit.parentId === 'placement:10')
    const refreshed = visible.toReversed().map((unit) => ({...unit, order: 0}))
    expect(
        buildUnitTreeMove(
            refreshed,
            {id: 'unit:20', parentId: 'placement:10'},
            {
                id: 'placement:10',
                position: 'first',
                placementNodeId: 'placement:10',
            },
            visible,
        )?.request.explicitDestinationOrderAfter,
    ).toEqual([20, 30, 5])
})
