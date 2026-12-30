import {ChevronDown, ChevronRight} from 'lucide-react'
import {useContext, type ReactNode} from 'react'

import {cn} from '@/shared/lib/utils'
import {
    ContextMenu,
    ContextMenuTrigger,
    ContextMenuContent,
    ContextMenuItem,
} from '@/shared/ui/context-menu'

import type {useUnitTreeDrag} from '../hooks/useUnitTreeDrag'
import type {EquipmentNode} from '../model/equipment'
import {TreeClipboardContext} from '../model/tree-clipboard'
import {treeClipboardKey} from '../utils/tree-clipboard-key'
import {EquipmentRowButton} from './EquipmentDiagnosticLevels'

type Props = {
    showDiagnosticLevels?: boolean
    unitDrag?: ReturnType<typeof useUnitTreeDrag>
    nodes: EquipmentNode[]
    selectedId: string | null
    expanded: Set<string>
    searching: boolean
    onSelect: (id: string) => void
    onToggle: (id: string) => void
    onProperties?: (id: string) => void
    renderUnitActions?: (id: string, parentId: string | null) => ReactNode
    renderPlacementActions?: (id: string) => ReactNode
    renderStandardActions?: (node: EquipmentNode) => ReactNode
}
export function EquipmentBranch(props: Props) {
    const clipboard = useContext(TreeClipboardContext)
    return (
        <ul className="min-w-0">
            {props.nodes.map((node) => {
                const hasChildren = node.children.length > 0
                const open = props.searching || props.expanded.has(node.id)
                const Chevron = open ? ChevronDown : ChevronRight
                const showLevels = node.kind === 'unit' && props.showDiagnosticLevels
                const drag = props.unitDrag
                const dropPosition = drag?.target?.id === node.id ? drag.target.position : undefined
                const draggable = drag !== undefined && drag.enabled(node)
                return (
                    <ContextMenu key={node.id}>
                        <li>
                            <div
                                onDragEnter={drag ? (event) => drag.over(event, node) : undefined}
                                onDragOver={drag ? (event) => drag.over(event, node) : undefined}
                                onDragLeave={
                                    drag ? (event) => drag.leave(event, node.id) : undefined
                                }
                                onDrop={drag ? (event) => drag.drop(event, node) : undefined}
                                className={cn(
                                    'flex min-h-6 items-start leading-5 gap-2',
                                    props.selectedId === node.id && 'bg-button text-ink-inverse',
                                )}
                            >
                                {hasChildren ? (
                                    <button
                                        type="button"
                                        aria-label={(open ? 'Свернуть ' : 'Раскрыть ') + node.name}
                                        aria-expanded={open}
                                        onClick={() => props.onToggle(node.id)}
                                        className="mt-0.5 flex size-6 shrink-0 items-center justify-center focus-visible:outline-2 focus-visible:outline-current"
                                    >
                                        <Chevron className="size-4" aria-hidden="true" />
                                    </button>
                                ) : (
                                    <span className="w-2 shrink-0" />
                                )}
                                <ContextMenuTrigger
                                    asChild
                                    disabled={
                                        props.renderStandardActions
                                            ? false
                                            : node.kind === 'unit'
                                              ? !props.onProperties && !props.renderUnitActions
                                              : !props.renderPlacementActions
                                    }
                                >
                                    <EquipmentRowButton
                                        diagnosticSourceId={showLevels ? node.sourceId : undefined}
                                        type="button"
                                        onClick={() => props.onSelect(node.id)}
                                        onKeyDown={
                                            clipboard &&
                                            (props.renderStandardActions ||
                                                props.renderUnitActions ||
                                                props.renderPlacementActions)
                                                ? (event) =>
                                                      treeClipboardKey(
                                                          event,
                                                          clipboard,
                                                          node,
                                                          !!props.renderStandardActions,
                                                      )
                                                : undefined
                                        }
                                        draggable={draggable || undefined}
                                        onDragStart={
                                            draggable
                                                ? (event) => drag.start(event, node)
                                                : undefined
                                        }
                                        onDragEnd={draggable ? drag.end : undefined}
                                        aria-current={
                                            props.selectedId === node.id ? 'true' : undefined
                                        }
                                        title={showLevels ? undefined : node.name}
                                        aria-label={node.name}
                                        className={cn(
                                            'flex min-w-0 flex-1 items-start gap-2 py-1 pr-2 text-left focus-visible:outline-2 focus-visible:outline-current',
                                            dropPosition === 'before' &&
                                                'shadow-[inset_0_2px] shadow-current',
                                            dropPosition === 'after' &&
                                                'shadow-[inset_0_-2px] shadow-current',
                                            dropPosition === 'first' &&
                                                'outline-2 outline-current outline-offset-[-2px]',
                                        )}
                                    >
                                        <span className="wrap-anywhere">{node.name}</span>
                                    </EquipmentRowButton>
                                </ContextMenuTrigger>
                            </div>
                            {hasChildren && open && (
                                <div className="pl-4">
                                    <EquipmentBranch {...props} nodes={node.children} />
                                </div>
                            )}
                        </li>
                        {props.renderStandardActions
                            ? props.renderStandardActions(node)
                            : node.kind === 'placement' && props.renderPlacementActions
                              ? props.renderPlacementActions(node.sourceId)
                              : node.kind === 'unit' && props.renderUnitActions
                                ? props.renderUnitActions(node.sourceId, node.parentId)
                                : node.kind === 'unit' &&
                                  props.onProperties && (
                                      <ContextMenuContent>
                                          <ContextMenuItem
                                              onSelect={() => props.onProperties?.(node.sourceId)}
                                          >
                                              Свойства
                                          </ContextMenuItem>
                                      </ContextMenuContent>
                                  )}
                    </ContextMenu>
                )
            })}
        </ul>
    )
}
