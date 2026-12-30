import {expect, test} from 'vitest'

import {parseStandards} from '../standards'
import {buildEquipmentTree, parseEquipmentList} from '../utils'

const item = {etalonId: 20, revision: 3, parentCategoryId: 12, name: 'Эталон', archived: false}

test('скрывает поддерево удалённой папки, не переносит подпапку в корень', () => {
    const records = parseStandards(
        '7',
        [
            {id: 10, catalog_id: 7, parent_id: null, name: 'Удалена', deleted_at: 'date'},
            {id: 11, catalog_id: 7, parent_id: 10, name: 'Дочерняя'},
            {id: 12, catalog_id: 7, parent_id: 11, name: 'Вложенная'},
        ],
        [item],
    )
    expect(records).toEqual([])
})

test('связывает папки по parentCategoryId и исключает архивные эталоны', () => {
    const records = parseStandards(
        '7',
        [
            {id: 10, catalog_id: 7, parent_id: 1, name: 'Насосы'},
            {id: 11, catalog_id: 7, parent_id: 10, name: 'Подпапка'},
            {id: 90, catalog_id: 8, name: 'Чужой'},
        ],
        [
            {...item, parentCategoryId: 10},
            {...item, etalonId: 21, parentCategoryId: 10, archived: true},
        ],
    )
    const tree = buildEquipmentTree(records)
    expect(tree.nodes).toHaveLength(1)
    expect(tree.nodes[0]?.children.map((node) => node.name)).toEqual(['20 - Эталон', 'Подпапка'])
    expect(records.find((record) => record.kind === 'unit')).toMatchObject({
        id: 'unit:standard:20',
        sourceId: '20',
        revision: 3,
    })
})

test('эталон без папки виден в корне, рабочий агрегат с тем же ID требует размещения', () => {
    const records = parseStandards(null, [], [{...item, parentCategoryId: null}])
    const units = parseEquipmentList([{id: 20, name: 'Рабочий'}], 'unit')
    expect(buildEquipmentTree([...records, ...units]).nodes.map((node) => node.id)).toEqual([
        'unit:standard:20',
    ])
    expect(units[0]?.id).toBe('unit:20')
})

test('отклоняет одинаковые ключи эталонов и сохраняет защиту от циклов', () => {
    expect(() => parseStandards('7', [], [item, item])).toThrow(/эталон/)
    const records = parseStandards(
        '7',
        [
            {id: 10, catalog_id: 7, parent_id: 11, name: 'A'},
            {id: 11, catalog_id: 7, parent_id: 10, name: 'B'},
        ],
        [],
    )
    expect(buildEquipmentTree(records).partial).toBe(true)
})

test('новая запись без позиции не разрывает порядок уже вставленных эталонов', () => {
    const records = parseStandards(
        null,
        [],
        [0, 1, null].map((orderIndex, i) => ({
            ...item,
            parentCategoryId: null,
            etalonId: i + 1,
            orderIndex,
        })),
    )
    expect(buildEquipmentTree(records).nodes.map((n) => n.sourceId)).toEqual(['1', '2', '3'])
})
