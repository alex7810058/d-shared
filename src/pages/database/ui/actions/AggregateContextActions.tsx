import {useState} from 'react'

import {ContextMenuContent, ContextMenuItem} from '@/shared/ui/context-menu'

import {useAggregateClipboard} from '../../model/aggregate-clipboard'
import {useAggregateEditorActivity} from '../../model/editor-activity'
import {AggregateDeleteDialog} from './AggregateDeleteDialog'
import {AggregatePropertiesDialog} from './AggregatePropertiesDialog'

export function AggregateContextActions({id, parentId}: {id: string; parentId?: string | null}) {
    const [dialog, setDialog] = useState<'properties' | 'delete' | null>(null)
    const clipboard = useAggregateClipboard()
    const activity = useAggregateEditorActivity()
    const placementId = Number(parentId?.replace(/^placement:/, ''))
    const numericId = Number(id)
    if (!Number.isSafeInteger(numericId) || numericId <= 0) return null
    return (
        <>
            <ContextMenuContent
                onCloseAutoFocus={(event) => {
                    if (dialog) event.preventDefault()
                }}
            >
                <ContextMenuItem onSelect={() => setDialog('properties')}>Свойства</ContextMenuItem>
                <ContextMenuItem
                    disabled={activity.protected || clipboard.busy}
                    title={
                        activity.protected
                            ? 'Сначала сохраните или отмените изменения агрегата'
                            : undefined
                    }
                    onSelect={() => void clipboard.copy(numericId)}
                >
                    Копировать
                </ContextMenuItem>
                <ContextMenuItem
                    disabled={
                        !Number.isSafeInteger(placementId) ||
                        placementId <= 0 ||
                        (!clipboard.hasSource && !clipboard.hasBlock) ||
                        clipboard.busy ||
                        activity.protected
                    }
                    onSelect={() =>
                        void clipboard.paste({kind: 'unit', placementId, afterUnitId: numericId})
                    }
                >
                    Вставить
                </ContextMenuItem>
                <ContextMenuItem
                    variant="destructive"
                    disabled={activity.protected}
                    title={
                        activity.protected
                            ? 'Сначала сохраните или отмените изменения агрегата'
                            : undefined
                    }
                    onSelect={() => setDialog('delete')}
                >
                    Удалить
                </ContextMenuItem>
            </ContextMenuContent>
            {dialog === 'properties' && (
                <AggregatePropertiesDialog id={numericId} close={() => setDialog(null)} />
            )}
            {dialog === 'delete' && (
                <AggregateDeleteDialog id={numericId} close={() => setDialog(null)} />
            )}
        </>
    )
}
