import type {CatalogItem} from '@/entities/catalog'
import {buildRepairWorksTree, type CatalogNode} from '@/features/catalog-tree'

import {findRepairWorksByCode} from '../utils/utils'

/** Строит дерево из всех работ, включая промежуточные ветки. */
export function repairSelectionTree(items: CatalogItem[]) {
    return buildRepairWorksTree([], items).nodes
}

/** Возвращает записи всей ветки, включая работу самого узла, если она существует. */
export function branchWorks(node: CatalogNode): CatalogItem[] {
    const work = node.item && 'catalog_category_id' in node.item ? [node.item] : []
    return [...work, ...node.children.flatMap(branchWorks)]
}

/** Отметка кода распространяется на все его рекомендации и дочерние работы. */
export function toggleRepairBranch(
    marked: ReadonlySet<number>,
    node: CatalogNode,
    checked: boolean,
    works: CatalogItem[] = branchWorks(node),
) {
    const next = new Set(marked)
    const codes = new Set(branchWorks(node).map((work) => work.ciid))
    for (const {id, ciid} of works) {
        if (!codes.has(ciid)) continue
        if (checked) next.add(id)
        else next.delete(id)
    }
    return next
}

/** Добавляет работы в порядке дерева, сохраняя исходные коды прежних назначений. */
export function appendRepairCodes(
    items: CatalogItem[],
    codes: string[],
    marked: ReadonlySet<number>,
    nodes = repairSelectionTree(items),
) {
    const assigned = new Set(
        codes.flatMap((code) => findRepairWorksByCode(items, code).map((row) => row.ciid)),
    )
    const additions = new Set<string>()
    for (const {id, ciid} of nodes.flatMap(branchWorks)) {
        if (ciid && marked.has(id) && !assigned.has(ciid)) additions.add(ciid)
    }
    return [...codes, ...additions]
}
