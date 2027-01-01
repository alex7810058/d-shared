import type {ReactElement} from 'react'

import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuTrigger,
} from '@/shared/ui/context-menu'

export function BearingRowMenu({
    children,
    firmActions,
    onCopy,
    canOpenForm,
    canDelete,
    onDelete,
}: {
    children: ReactElement
    firmActions?: {addBearing?: () => void; edit: () => void}
    onCopy?: () => void
    canOpenForm: boolean
    canDelete: boolean
    onDelete: () => void
}) {
    return (
        <ContextMenu>
            <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
            <ContextMenuContent className="font-catalogs">
                {firmActions && (
                    <>
                        <ContextMenuItem
                            disabled={!canOpenForm || !firmActions.addBearing}
                            onSelect={firmActions.addBearing}
                        >
                            Добавить подшипник
                        </ContextMenuItem>
                        <ContextMenuItem disabled={!canOpenForm} onSelect={firmActions.edit}>
                            Редактировать
                        </ContextMenuItem>
                    </>
                )}
                {onCopy && (
                    <ContextMenuItem disabled={!canOpenForm} onSelect={onCopy}>
                        Создать по примеру
                    </ContextMenuItem>
                )}
                <ContextMenuItem variant="destructive" disabled={!canDelete} onSelect={onDelete}>
                    {firmActions ? 'Удалить фирму' : 'Удалить подшипник'}
                </ContextMenuItem>
            </ContextMenuContent>
        </ContextMenu>
    )
}
