import {expect, test} from 'vitest'

import type {CatalogItem} from '@/entities/catalog'

import {previewRepairWorks, repairAssignmentRows} from '../utils/utils'
import {appendRepairCodes, repairSelectionTree, toggleRepairBranch} from './repair-selection'

function work(id: number, ciid: string): CatalogItem {
    return {
        id,
        ciid,
        name: 'Работа ' + ciid,
        catalog_id: 2,
        catalog_category_id: null,
        parent_id: 1,
        path: null,
        order_index: 0,
        deleted_at: null,
        details: null,
    }
}

const works = [work(1, '1.1'), work(2, '1.1.1'), work(3, '1.10'), work(4, '2'), work(5, '2')]

test('виртуальная ветка не попадает в назначение, отметка работы включает её потомков', () => {
    const [root] = repairSelectionTree(works)
    expect(root!.item).toBeNull()
    const branch = root!.children[0]!
    const all = toggleRepairBranch(new Set(), root!, true)
    expect(all).toEqual(new Set([1, 2, 3]))
    const partial = toggleRepairBranch(all, branch.children[0]!, false)
    expect(partial).toEqual(new Set([1, 3]))
    expect(toggleRepairBranch(partial, branch, false)).toEqual(new Set([3]))
    expect(toggleRepairBranch(partial, branch, true)).toEqual(all)
    expect(appendRepairCodes(works, ['1.1.', 'неизвестно'], all)).toEqual([
        '1.1.',
        'неизвестно',
        '1.1.1',
        '1.10',
    ])
})

test('точное совпадение с точкой имеет приоритет, несколько работ назначаются одним кодом', () => {
    const exact = [...works, work(6, '1.1.')]
    expect(appendRepairCodes(exact, ['1.1.'], new Set([1, 4, 5, 6]))).toEqual(['1.1.', '1.1', '2'])
})

test('дерево и обе таблицы показывают все работы по одному назначенному коду', () => {
    const nodes = repairSelectionTree(works).filter((n) => n.item?.ciid === '2')
    expect(nodes.map((n) => n.item?.id)).toEqual([4, 5])
    expect(nodes[0]?.id).not.toEqual(nodes[1]?.id)
    const both = toggleRepairBranch(new Set(), nodes[1]!, true, works)
    expect(both).toEqual(new Set([4, 5]))
    expect(toggleRepairBranch(both, nodes[0]!, false, works)).toEqual(new Set())
    expect(repairAssignmentRows(['2'], works).map((x) => x.workId)).toEqual([4, 5])
    expect(previewRepairWorks(['2'], [], works, true)).toHaveLength(2)
})
