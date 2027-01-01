import {useContext} from 'react'

import {ContextMenuItem, ContextMenuSeparator} from '@/shared/ui/context-menu'

import {SchemeActionsContext} from '../model/scheme-actions'

export function SchemeBlockMenuItems({properties}: {properties: () => void}) {
    const actions = useContext(SchemeActionsContext)
    return (
        <>
            <ContextMenuItem disabled>Вырезать</ContextMenuItem>
            <ContextMenuItem disabled>Удалить</ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem disabled={!actions || actions.saving} onSelect={properties}>
                Свойства
            </ContextMenuItem>
        </>
    )
}
