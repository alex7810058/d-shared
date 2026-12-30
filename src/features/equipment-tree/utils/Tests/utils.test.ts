import {expect, test} from 'vitest'

import {buildEquipmentTree, parseEquipmentList, getEquipmentTreeSearch} from '../utils'

test('передаёт точный код агрегата для MEAS27 и исключает код без владельца', () => {
    const rows = ['Dv8 ', '????????', '???', '  '].map((unitid, index) => ({
        id: index + 1,
        name: 'Агрегат',
        unitid,
    }))
    expect(
        parseEquipmentList(rows, 'unit')
            .slice(1, 3)
            .map(({name}) => name),
    ).toEqual(['??? - Агрегат', '??? - Агрегат'])
    expect(parseEquipmentList(rows, 'unit').map(({unitId}) => unitId)).toEqual([
        'Dv8 ',
        undefined,
        undefined,
        undefined,
    ])
})

test('переносит только состояние дерева между страницами', () => {
    const search = getEquipmentTreeSearch(
        '?tree=standards&q=насос&node=unit%3A2&referenceQ=эталон&referenceNode=unit%3Astandard%3A1&sort=desc',
    )
    const params = new URLSearchParams(search)
    expect([...params.keys()]).toEqual(['tree', 'q', 'node', 'referenceQ', 'referenceNode'])
    expect(params.get('q')).toBe('насос')
    expect(getEquipmentTreeSearch('?tree=invalid&page=2')).toBe('')
})

test('проверяет ответ, нормализует ID и исключает удалённые записи', () => {
    expect(
        parseEquipmentList(
            {
                rows: [
                    {id: 1, name: 'Цех'},
                    {id: 2, deleted_at: 'date'},
                ],
            },
            'placement',
        ),
    ).toEqual([
        {
            id: 'placement:1',
            sourceId: '1',
            name: 'Цех',
            parentId: null,
            order: 0,
            kind: 'placement',
        },
    ])
    expect(() => parseEquipmentList({}, 'unit')).toThrow(/некорректн|Некорректн/)
    expect(() => parseEquipmentList([{name: 'Нет ID'}], 'unit')).toThrow(/некорректн|Некорректн/)
})

test('связывает места и агрегаты, сортирует, сохраняет предков при поиске', () => {
    const placements = parseEquipmentList(
        [
            {id: 1, name: 'Завод'},
            {id: 2, parent_id: '1', name: 'Цех'},
        ],
        'placement',
    )
    const units = parseEquipmentList(
        [
            {id: 1, placement_id: 2, name: 'Насос', unitid: 'Н1', order_index: 2},
            {id: 2, placement_id: 2, name: 'Мотор', order_index: 1},
        ],
        'unit',
    )
    const result = buildEquipmentTree([...placements, ...units], 'насос')
    expect(result.nodes[0]?.children[0]?.children.map((n) => n.name)).toEqual(['Н1 - Насос'])
    expect(
        buildEquipmentTree([...placements, ...units]).nodes[0]?.children[0]?.children[0]?.name,
    ).toBe('2 - Мотор')
})

test('скрывает всю удалённую ветку, оставляя соседнее размещение с агрегатом', () => {
    const placements = parseEquipmentList(
        [
            {id: 1, name: 'Завод'},
            {id: 2, parent_id: 1, name: 'Цех', deleted_at: '2026-12-24'},
            {id: 3, parent_id: 2, name: 'Зал'},
            {id: 4, parent_id: 3, name: 'Линия'},
            {id: 5, parent_id: 1, name: 'Соседний цех'},
        ],
        'placement',
    )
    const units = parseEquipmentList(
        [
            {id: 6, placement_id: 4, name: 'Скрытый'},
            {id: 7, placement_id: 5, name: 'Сосед'},
        ],
        'unit',
    )
    expect(placements.map((row) => row.sourceId)).toEqual(['1', '5'])
    expect(buildEquipmentTree([...placements, ...units], 'Скрытый').nodes).toHaveLength(0)
    expect(
        buildEquipmentTree([...placements, ...units]).nodes[0]?.children[0]?.children[0]?.id,
    ).toBe('unit:7')
})

test('отображает потерянных родителей и циклы без зависания', () => {
    const records = parseEquipmentList(
        [
            {id: 1, parent_id: 2, name: 'A'},
            {id: 2, parent_id: 1, name: 'B'},
            {id: 3, parent_id: 99, name: 'C'},
        ],
        'placement',
    )
    const result = buildEquipmentTree(records)
    expect(result.partial).toBe(true)
    expect(result.nodes).toHaveLength(3)
})

test('сначала агрегаты, затем места независимо от order_index; агрегаты с равным порядком сохраняют порядок ответа', () => {
    const placements = parseEquipmentList(
        [
            {id: 1, name: 'Завод'},
            {id: 2, parent_id: 1, name: 'Цех', order_index: -10},
        ],
        'placement',
    )
    const units = parseEquipmentList(
        [
            {id: 9, name: 'А', placement_id: 1, order_index: 20},
            {id: 3, name: 'Б', placement_id: 1, order_index: 20},
        ],
        'unit',
    )
    expect(
        buildEquipmentTree([...placements, ...units]).nodes[0]?.children.map((node) => node.id),
    ).toEqual(['unit:9', 'unit:3', 'placement:2'])
})

test('не показывает агрегаты без места и с отсутствующим местом, в том числе при поиске', () => {
    const units = parseEquipmentList(
        [
            {id: 1, name: 'Без места'},
            {id: 2, name: 'Удалённое место', placement_id: 99},
        ],
        'unit',
    )
    expect(buildEquipmentTree(units).nodes).toEqual([])
    expect(buildEquipmentTree(units, 'мест').nodes).toEqual([])
})

test.each(['emergency', 'warning', 'satisfactory', 'unknown'])(
    'сохраняет statusType %s агрегата',
    (statusType) => {
        expect(parseEquipmentList([{id: 1, name: 'А', statusType}], 'unit')[0]).toHaveProperty(
            'statusType',
            statusType,
        )
    },
)

test('неизвестный статус получает fallback Vue', () => {
    expect(
        parseEquipmentList([{id: 1, name: 'А', statusType: 'invalid'}], 'unit')[0],
    ).toHaveProperty('statusType', 'satisfactory')
})
