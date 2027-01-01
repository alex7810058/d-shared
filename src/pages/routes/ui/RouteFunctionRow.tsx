import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'

import type {RouteItem} from '../model/types'
import type {RouteMenuActions} from '../utils/route-tree-actions'
import {RouteContextMenu, type WholeRouteDeleteAction} from './RouteContextMenu'

/** Показывает строку функции в дереве маршрута. */
export function RouteFunctionRow({
    item,
    label,
    selected,
    disabled,
    draft,
    select,
    actions,
    wholeRouteDelete,
}: {
    item: RouteItem
    label: string
    selected: boolean
    disabled?: boolean
    draft?: boolean
    select: (id: number) => void
    actions?: RouteMenuActions
    wholeRouteDelete?: WholeRouteDeleteAction
}) {
    return (
        <RouteContextMenu
            target={{kind: 'item', itemId: item.id}}
            actions={actions}
            wholeRouteDelete={wholeRouteDelete}
        >
            <Button
                type="button"
                variant="ghost"
                aria-label={
                    draft && item.id < 0
                        ? `${label} · черновик`
                        : `${label} · №${item.id}${draft ? ' · черновик' : ''}`
                }
                aria-current={selected ? 'true' : undefined}
                disabled={disabled}
                onClick={() => select(item.id)}
                className={cn(
                    'hover:bg-accent-10 flex min-h-9.25 w-full justify-start rounded-none px-3 py-1 pl-14 text-left text-base leading-none font-normal',
                    selected && 'bg-blue-20 hover:bg-blue-20',
                )}
            >
                <span className="truncate">
                    {label}
                    {draft && ' · черновик'}
                </span>
            </Button>
        </RouteContextMenu>
    )
}
