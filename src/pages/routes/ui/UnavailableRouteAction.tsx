import {FolderOpen, Pencil, Plus, RefreshCw, Trash2} from 'lucide-react'
import {forwardRef, type ComponentProps, type ReactNode} from 'react'

import {Button} from '@/shared/ui/button'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

/** Показывает название действия даже при недоступной кнопке. */
export const RouteActionButton = forwardRef<HTMLButtonElement, ComponentProps<typeof Button>>(
    function RouteActionButton({title, disabled, ...props}, ref) {
        return (
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <span
                            className="inline-flex"
                            role={disabled ? 'group' : undefined}
                            aria-label={disabled ? title : undefined}
                            tabIndex={disabled ? 0 : undefined}
                        >
                            <Button {...props} ref={ref} disabled={disabled} />
                        </span>
                    </TooltipTrigger>
                    {title && <TooltipContent side="top">{title}</TooltipContent>}
                </Tooltip>
            </TooltipProvider>
        )
    },
)
const actions = {
    addFulcrum: {label: 'Добавить опору', Icon: Plus},
    addFunction: {label: 'Добавить функцию', Icon: Plus},
    edit: {label: 'Редактировать функцию', Icon: Pencil},
    delete: {label: 'Удалить функцию', Icon: Trash2},
    load: {label: 'Загрузить маршрут из рабочей базы', Icon: FolderOpen},
    convert: {label: 'Привести маршрут к выбранному прибору', Icon: RefreshCw},
}
function UnavailableRouteAction({action}: {action: keyof typeof actions}) {
    const {label, Icon} = actions[action]
    return (
        <RouteActionButton variant="ghost" size="icon-sm" aria-label={label} title={label} disabled>
            <Icon />
        </RouteActionButton>
    )
}
export type RouteGroupActions = {copy: ReactNode; paste: ReactNode; remove: ReactNode}

/** Размещает одинаковые действия над деревом маршрута для всех приборов. */
export function RouteActionBar({
    label,
    addFulcrum,
    addFunction,
    edit,
    remove,
    groupActions,
    operations,
    load,
    etalonLoad,
    convert,
    hideEdit = false,
}: {
    label: string
    addFulcrum?: ReactNode
    addFunction?: ReactNode
    edit?: ReactNode
    remove?: ReactNode
    groupActions?: RouteGroupActions
    operations?: ReactNode
    load?: ReactNode
    etalonLoad?: ReactNode
    convert?: ReactNode
    hideEdit?: boolean
}) {
    return (
        <div
            role="toolbar"
            aria-label={label}
            className="flex min-h-13 shrink-0 flex-wrap content-center items-center gap-1 px-3 py-2"
        >
            {addFulcrum ?? <UnavailableRouteAction action="addFulcrum" />}
            {addFunction ?? <UnavailableRouteAction action="addFunction" />}
            {!hideEdit && (edit ?? <UnavailableRouteAction action="edit" />)}
            {(groupActions?.copy || groupActions?.paste) && (
                <div className="flex gap-1">
                    {groupActions.copy}
                    {groupActions.paste}
                </div>
            )}
            {groupActions?.remove ?? remove ?? <UnavailableRouteAction action="delete" />}
            {operations ?? (
                <>
                    {load ?? <UnavailableRouteAction action="load" />}
                    {etalonLoad}
                    {convert ?? <UnavailableRouteAction action="convert" />}
                </>
            )}
        </div>
    )
}
