import {useContext, type ReactNode} from 'react'
import {useMatch} from 'react-router'

import {paths} from '@/shared/config/routes'

import {useEquipmentTreeContext} from '../hooks/useEquipmentSelection'
import {useTreeItemMove} from '../hooks/useTreeItemMove'
import {UnitTreeMoveContext} from '../model/context'
import {EquipmentPanel} from './EquipmentPanel'
import {UnitTreeMoveDialog} from './UnitTreeMoveDialog'

export function EquipmentSidebar({
    toolbar,
    renderUnitActions,
    renderPlacementActions,
    protectedDraft,
}: {
    toolbar?: ReactNode
    renderUnitActions?: (id: string, parentId: string | null) => ReactNode
    renderPlacementActions?: (id: string) => ReactNode
    protectedDraft?: boolean
}) {
    const tree = useEquipmentTreeContext()
    const move = useContext(UnitTreeMoveContext)
    const inDatabase = Boolean(useMatch(paths.database))
    const item = useTreeItemMove(tree.records, tree.tab)
    const canMove =
        inDatabase && tree.state === 'ready' && !protectedDraft && !item.working && !move?.working
    return (
        <>
            <EquipmentPanel
                tree={tree}
                toolbar={toolbar}
                renderUnitActions={renderUnitActions}
                renderPlacementActions={renderPlacementActions}
                protectedDraft={protectedDraft}
                onMoveItem={canMove && !move?.pending ? item.move : undefined}
                onMoveUnit={
                    canMove &&
                    tree.tab === 'aggregates' &&
                    move &&
                    (!move.pending || move.verificationDismissed)
                        ? move.preview
                        : undefined
                }
            />
            {inDatabase && move && (
                <UnitTreeMoveDialog move={move} protectedDraft={protectedDraft} />
            )}
        </>
    )
}
