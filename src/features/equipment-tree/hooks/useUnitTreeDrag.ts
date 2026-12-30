import {useRef, useState, type DragEvent} from 'react'

import type {EquipmentNode, EquipmentTreeTab} from '../model/equipment'
import {canDropTreeItem, type TreeItemMove} from '../utils/tree-item-move'
import type {UnitTreeDragSource, UnitTreeDrop} from '../utils/unit-tree-move'

/** Обрабатывает сброс на строку обеих вкладок и на свободное место в корне. */
export function useUnitTreeDrag(
    tab: EquipmentTreeTab,
    onMove?: (source: UnitTreeDragSource, drop: UnitTreeDrop) => void,
    onItem?: TreeItemMove,
) {
    const dragged = useRef<{
        node: EquipmentNode
        tab: EquipmentTreeTab
        move?: TreeItemMove
    } | null>(null)
    const [target, setTarget] = useState<UnitTreeDrop | null>(null)

    function endDrag() {
        dragged.current = null
        setTarget(null)
    }

    function getTarget(event: DragEvent<HTMLElement>, node: EquipmentNode | null) {
        const source = dragged.current
        if (!source || source.tab !== tab || !canDropTreeItem(source.node, node)) return
        const unit = tab === 'aggregates' && source.node.kind === 'unit'
        if (unit ? !node || !onMove : !onItem) return
        const bounds = event.currentTarget.getBoundingClientRect()
        const position =
            !node || (node.kind === 'placement' && source.node.kind === 'unit')
                ? 'first'
                : event.clientY < bounds.top + bounds.height / 2
                  ? 'before'
                  : 'after'
        return {
            id: node?.id ?? 'root',
            placementNodeId: node?.kind === 'placement' ? node.id : (node?.parentId ?? null),
            position,
        } satisfies UnitTreeDrop
    }

    if (!onMove && !onItem) return
    return {
        target,
        enabled(node: EquipmentNode) {
            return tab === 'aggregates' && node.kind === 'unit' ? !!onMove : !!onItem
        },
        start(event: DragEvent<HTMLElement>, node: EquipmentNode) {
            dragged.current = {node, tab, move: onItem}
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('application/x-diez-unit', node.id)
        },
        over(event: DragEvent<HTMLElement>, node: EquipmentNode | null) {
            event.stopPropagation()
            const next = getTarget(event, node)
            if (!next) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            setTarget((current) =>
                current?.id === next.id && current.position === next.position ? current : next,
            )
        },
        leave(event: DragEvent<HTMLElement>, id: string) {
            if (
                event.relatedTarget instanceof Node &&
                event.currentTarget.contains(event.relatedTarget)
            )
                return
            setTarget((current) => (current?.id === id ? null : current))
        },
        drop(event: DragEvent<HTMLElement>, node: EquipmentNode | null) {
            event.stopPropagation()
            const source = dragged.current
            const drop = getTarget(event, node)
            endDrag()
            if (!source || !drop) return
            event.preventDefault()
            if (tab === 'aggregates' && source.node.kind === 'unit') onMove?.(source.node, drop)
            else
                source.move?.(source.node, {
                    target: node,
                    position: drop.position === 'first' ? 'last' : drop.position,
                })
        },
        end: endDrag,
    }
}
