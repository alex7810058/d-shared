import {ContextMenuContent, ContextMenuItem} from '@/shared/ui/context-menu'

import {useAggregateClipboard} from '../../model/aggregate-clipboard'
import {useAggregateEditorActivity} from '../../model/editor-activity'

export function AggregatePlacementActions({id}: {id: string}) {
    const clipboard = useAggregateClipboard()
    const activity = useAggregateEditorActivity()
    const placementId = Number(id)
    const valid = Number.isSafeInteger(placementId) && placementId > 0
    return (
        <ContextMenuContent>
            <ContextMenuItem
                disabled={!valid || !clipboard.hasSource || clipboard.busy || activity.protected}
                onSelect={() =>
                    void clipboard.paste({kind: 'unit', placementId, afterUnitId: null})
                }
            >
                Вставить
            </ContextMenuItem>
        </ContextMenuContent>
    )
}
