import {expect, test} from 'vitest'

import {etalonFixture} from '../../api/Tests/__fixtures__/etalon'
import {parseStandards} from '../standards'
import {buildTreeItemMove, treeItemOrderMatches} from '../tree-item-move'
import {parseEquipmentList} from '../utils'

const standard = (etalonId: number, parentCategoryId: number, orderIndex: number | null) => ({
    ...etalonFixture(),
    etalonId,
    parentCategoryId,
    orderIndex,
})
const groups = [10, 20, 30].map((id) => ({
    id,
    catalog_id: 5,
    name: 'Папка ' + id,
    parent_id: id === 30 ? 20 : 1,
}))
const records = parseStandards('5', groups, [
    standard(1, 10, 0),
    standard(2, 20, 1),
    standard(3, 20, 1),
    standard(4, 20, null),
])

test.each([
    ['before', 5, 2, [2, 1, 3, 4]],
    ['after', 5, 3, [2, 3, 1, 4]],
    ['last', 1, 4, [2, 3, 4, 1]],
] as const)(
    'при переносе в заполненную папку %s сохраняет порядок соседей R13',
    (position, index, afterId, order) => {
        const plan = buildTreeItemMove(records, 'standards', records[3]!, {
            target: records[index]!,
            position,
        })!
        expect(plan).toMatchObject({
            sourceOrder: [],
            destinationOrder: order,
            request: {afterId, sourceParentId: 10, targetParentId: 20},
        })
        const saved = parseStandards(
            '5',
            groups,
            order.map((id, i) => standard(id, 20, i)),
        )
        expect(treeItemOrderMatches(saved, plan)).toBe(true)
        expect(treeItemOrderMatches([...saved, records[3]!], plan)).toBe(false)
        expect(
            treeItemOrderMatches(
                saved.map((row) => (row.kind === 'unit' ? {...row, order: null} : row)),
                plan,
            ),
        ).toBe(false)
    },
)

test('отклоняет чужого родителя при перестановке папок обоих деревьев', () => {
    const placements = parseEquipmentList(
        groups.map((row) => ({...row, parent_id: row.parent_id === 1 ? null : row.parent_id})),
        'placement',
    )
    expect(
        buildTreeItemMove(records, 'standards', records[0]!, {
            target: records[2]!,
            position: 'before',
        }),
    ).toBeNull()
    expect(
        buildTreeItemMove(placements, 'aggregates', placements[0]!, {
            target: placements[2]!,
            position: 'after',
        }),
    ).toBeNull()
    expect(
        buildTreeItemMove(records, 'standards', records[2]!, {target: null, position: 'last'}),
    ).toBeNull()
})
