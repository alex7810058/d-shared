import type {EquipmentRecord, EquipmentTreeTab} from '../model/equipment'
import {compareEquipmentOrder} from './utils'

type Kind = 'category' | 'placement' | 'etalon'
export type TreeItemDrop = {target: EquipmentRecord | null; position: 'before' | 'after' | 'last'}
export type TreeItemMove = (source: EquipmentRecord, drop: TreeItemDrop) => void

function siblings(records: EquipmentRecord[], kind: Kind, parent: number | null) {
    const parentId =
        parent === null
            ? null
            : kind === 'placement'
              ? 'placement:' + parent
              : 'placement:standard:' + parent
    return records
        .filter(
            (item) =>
                item.parentId === parentId &&
                item.kind === (kind === 'etalon' ? 'unit' : 'placement'),
        )
        .sort(compareEquipmentOrder)
        .map((row) => ({id: Number(row.sourceId), orderIndex: row.order}))
}

/** Принимает у папок только соседей. Эталон можно унести в другую папку или в корень. */
export function canDropTreeItem(source: EquipmentRecord, target: EquipmentRecord | null) {
    if (source.kind === 'placement')
        return target
            ? target.kind === 'placement' &&
                  source.id !== target.id &&
                  source.parentId === target.parentId
            : source.parentId === null
    return source.id !== target?.id
}

/** Строит запрос из полных списков до фильтрации поиском. Индекс null сохраняется в снимке. */
export function buildTreeItemMove(
    records: EquipmentRecord[],
    tab: EquipmentTreeTab,
    source: EquipmentRecord,
    {target, position}: TreeItemDrop,
) {
    if (!canDropTreeItem(source, target) || (tab === 'aggregates' && source.kind === 'unit'))
        return null
    const kind: Kind =
        tab === 'aggregates' ? 'placement' : source.kind === 'unit' ? 'etalon' : 'category'
    const parent = (key: string | null) =>
        key === null
            ? null
            : Number(records.find((row) => row.kind === 'placement' && row.id === key)?.sourceId)
    const sourceParentId = parent(source.parentId)
    const targetParentId =
        target === null
            ? null
            : position === 'last'
              ? Number(target.sourceId)
              : parent(target.parentId)
    const id = Number(source.sourceId)
    if (
        [id, sourceParentId, targetParentId].some(
            (key) => key !== null && (!Number.isSafeInteger(key) || key <= 0),
        )
    )
        return null
    const same = sourceParentId === targetParentId
    const sourceBefore = siblings(records, kind, sourceParentId)
    const destinationBefore = same ? sourceBefore : siblings(records, kind, targetParentId)
    if (!sourceBefore.some((item) => item.id === id)) return null
    const rest = sourceBefore.filter((item) => item.id !== id).map((item) => item.id)
    const destinationOrder = same ? rest : destinationBefore.map((item) => item.id)
    const anchor =
        position === 'last'
            ? destinationOrder.length
            : destinationOrder.indexOf(Number(target?.sourceId))
    if (anchor < 0) return null
    const index = anchor + (position === 'after' ? 1 : 0)
    const afterId = destinationOrder[index - 1] ?? null
    destinationOrder.splice(index, 0, id)
    if (
        same &&
        sourceBefore.every((item, i) => item.id === destinationOrder[i] && item.orderIndex === i)
    )
        return null
    return {
        request: {
            kind,
            id,
            sourceParentId,
            targetParentId,
            afterId,
            sourceBefore,
            destinationBefore,
        },
        sourceOrder: rest,
        destinationOrder,
    }
}

export type TreeItemMovePlan = NonNullable<ReturnType<typeof buildTreeItemMove>>

/** Сверяет полный порядок и размещение обеих групп, включая опустевшую исходную папку. */
export function treeItemOrderMatches(records: EquipmentRecord[], plan: TreeItemMovePlan) {
    const {kind, sourceParentId, targetParentId} = plan.request
    function matches(parent: number | null, order: number[]) {
        const rows = siblings(records, kind, parent)
        return (
            rows.length === order.length &&
            rows.every((row, index) => row.id === order[index] && row.orderIndex === index)
        )
    }
    return (
        matches(sourceParentId, plan.sourceOrder) && matches(targetParentId, plan.destinationOrder)
    )
}
