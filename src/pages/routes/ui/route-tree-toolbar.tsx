import {ClipboardPaste, Copy, Plus, Trash2, type LucideIcon} from 'lucide-react'

import {DataState} from '@/shared/ui/data-state'

import type {EditorTarget} from '../model/editor-mutation'
import {
    canPasteRouteGroup,
    type RouteGroup,
    type RouteMenuActions,
    type RouteTreeCommand,
} from '../utils/route-tree-actions'
import {routeAddLabel, routeCopyLabel, routeDeleteLabel, routePasteLabel} from './RouteContextMenu'
import {RouteActionButton, type RouteGroupActions} from './UnavailableRouteAction'

/** Строит кнопки дерева из тех же возможностей, что и контекстное меню. */
export function routeTreeToolbar(
    actions: RouteMenuActions | undefined,
    addTarget: EditorTarget | undefined,
    group: RouteGroup | undefined,
) {
    if (!actions) return {}
    const button = (
        action: RouteTreeCommand,
        target: EditorTarget,
        label: string,
        Icon: LucideIcon,
        {disabled = actions.disabled, showLabel = false} = {},
    ) => {
        if (actions.supports?.(action, target) === false) return undefined
        return (
            <RouteActionButton
                type="button"
                variant={showLabel ? 'default' : 'ghost'}
                size={showLabel ? 'sm' : 'icon-sm'}
                aria-label={label}
                title={label}
                disabled={disabled}
                onClick={() => actions.command(action, target)}
            >
                <Icon />
                {showLabel && label}
            </RouteActionButton>
        )
    }

    const contextAdd = addTarget && button('add', addTarget, routeAddLabel(addTarget), Plus)
    if (!group) return {contextAdd}
    const fulcrum = group.kind === 'fulcrum'
    const label = fulcrum ? 'Добавить направление' : routeAddLabel(group)
    const add = button('add', group, label, Plus, {showLabel: true})
    const groupPrompt = add && (
        <DataState title={fulcrum ? 'Выберите направление' : 'Выберите функцию'} action={add} />
    )
    const groupActions: RouteGroupActions = {
        copy: button('copy', group, routeCopyLabel(group), Copy),
        paste: button('paste', group, routePasteLabel(group.kind), ClipboardPaste, {
            disabled: !canPasteRouteGroup(actions, group.kind),
        }),
        remove: button('delete', group, routeDeleteLabel(group), Trash2),
    }
    return {
        contextAdd,
        groupPrompt,
        groupActions:
            groupActions.copy || groupActions.paste || groupActions.remove
                ? groupActions
                : undefined,
    }
}
