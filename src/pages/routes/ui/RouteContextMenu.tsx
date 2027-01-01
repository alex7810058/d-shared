import type {ReactNode} from 'react'

import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuTrigger,
} from '@/shared/ui/context-menu'

import type {CalculationRouteTarget} from '../model/editor-mutation'
import {
    canPasteRouteGroup,
    type CalculationRouteGroup,
    type RouteMenuActions,
    type RouteTreeCommand,
} from '../utils/route-tree-actions'

export interface WholeRouteDeleteAction {
    disabled: boolean
    run: () => void
}

function isRouteGroup<Target extends CalculationRouteTarget>(
    target: Target | undefined,
): target is Target & CalculationRouteGroup {
    return target?.kind === 'fulcrum' || target?.kind === 'direction'
}

/** Возвращает название добавления на выбранном уровне дерева. */
export function routeAddLabel(target: CalculationRouteTarget) {
    if (target.kind === 'route') return 'Добавить маршрут опоры'
    if (target.kind === 'fulcrum') return 'Добавить маршрут направления'
    return 'Добавить функцию измерения'
}

/** Называет копирование выбранной ветки. */
export function routeCopyLabel(
    target: Extract<CalculationRouteTarget, {kind: 'fulcrum' | 'direction'}>,
) {
    return target.kind === 'fulcrum' ? 'Копировать маршрут опоры' : 'Копировать маршрут направления'
}

/** Называет вставку маршрута выбранного уровня. */
export function routePasteLabel(kind: 'fulcrum' | 'direction') {
    return kind === 'fulcrum' ? 'Вставить маршрут опоры' : 'Вставить маршрут направления'
}

/** Называет удаление с учётом выбранного уровня дерева. */
export function routeDeleteLabel(target: CalculationRouteTarget) {
    if (target.kind === 'route') return 'Очистить маршрут'
    if (target.kind === 'fulcrum') return 'Удалить маршрут опоры'
    if (target.kind === 'direction') return 'Удалить маршрут направления'
    return 'Удалить функцию'
}

export function RouteContextMenu<Target extends CalculationRouteTarget>({
    children,
    target,
    actions,
    wholeRouteDelete,
}: {
    children: ReactNode
    target?: Target
    actions?: RouteMenuActions<Target>
    wholeRouteDelete?: WholeRouteDeleteAction
}) {
    const supports = (action: RouteTreeCommand, target: Target) =>
        actions?.supports?.(action, target) ?? !!actions
    const group = isRouteGroup(target) ? target : null
    const canAdd = target && target.kind !== 'item' && supports('add', target)
    const canCopy = group && supports('copy', group)
    const canPaste =
        target &&
        (group || (target.kind === 'route' && actions?.clipboardKind)) &&
        supports('paste', target)
    const rootPasteKinds =
        target?.kind === 'route' && actions?.pasteFromRoot ? (actions.clipboardKinds ?? []) : []
    const canDelete =
        target && (target.kind !== 'route' || !actions?.hideRootClear) && supports('delete', target)
    const hasActions = canAdd || canCopy || canPaste || canDelete || rootPasteKinds.length > 0
    if (target && !hasActions && !wholeRouteDelete) return children
    const menuDisabled =
        (!hasActions || actions?.disabled) && (!wholeRouteDelete || wholeRouteDelete.disabled)
    return (
        <ContextMenu>
            <ContextMenuTrigger
                asChild
                disabled={menuDisabled}
                onContextMenu={(event) => {
                    event.stopPropagation()
                    if (menuDisabled) event.preventDefault()
                }}
            >
                {children}
            </ContextMenuTrigger>
            <ContextMenuContent>
                {actions && canAdd && (
                    <ContextMenuItem
                        disabled={actions.disabled}
                        onSelect={() => actions.command('add', target)}
                    >
                        {routeAddLabel(target)}
                    </ContextMenuItem>
                )}
                {actions && canPaste && target?.kind === 'route' && actions.clipboardKind && (
                    <ContextMenuItem
                        disabled={actions.disabled}
                        onSelect={() => actions.command('paste', target)}
                    >
                        {routePasteLabel(actions.clipboardKind)}
                    </ContextMenuItem>
                )}
                {rootPasteKinds.map((kind) => (
                    <ContextMenuItem
                        key={kind}
                        disabled={!actions || !canPasteRouteGroup(actions, kind)}
                        onSelect={() => actions?.pasteFromRoot?.(kind)}
                    >
                        {routePasteLabel(kind)}
                    </ContextMenuItem>
                ))}
                {actions && group && canCopy && (
                    <ContextMenuItem
                        disabled={actions.disabled}
                        onSelect={() => actions.command('copy', group)}
                    >
                        {routeCopyLabel(group)}
                    </ContextMenuItem>
                )}
                {actions && group && canPaste && (
                    <ContextMenuItem
                        disabled={!canPasteRouteGroup(actions, group.kind)}
                        onSelect={() => actions.command('paste', group)}
                    >
                        {routePasteLabel(group.kind)}
                    </ContextMenuItem>
                )}
                {actions && canDelete && (
                    <ContextMenuItem
                        variant="destructive"
                        disabled={actions.disabled}
                        onSelect={() => actions.command('delete', target)}
                    >
                        {routeDeleteLabel(target)}
                    </ContextMenuItem>
                )}
                {wholeRouteDelete && (
                    <>
                        {hasActions && <ContextMenuSeparator />}
                        <ContextMenuItem
                            variant="destructive"
                            disabled={wholeRouteDelete.disabled}
                            onSelect={wholeRouteDelete.run}
                        >
                            Удалить весь маршрут
                        </ContextMenuItem>
                    </>
                )}
            </ContextMenuContent>
        </ContextMenu>
    )
}
