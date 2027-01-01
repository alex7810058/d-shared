import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'

import {usePlacementDeletion} from '../../hooks/usePlacementDeletion'
import {useAggregateEditorActivity} from '../../model/editor-activity'

export function PlacementDeleteDialog({
    group,
    close,
}: {
    group: {id: number; name: string}
    close: () => void
}) {
    const activity = useAggregateEditorActivity()
    const remove = usePlacementDeletion(group.id, close)
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !remove.isPending) close()
            }}
        >
            <DialogContent showCloseButton={!remove.isPending}>
                <DialogTitle>Удалить группу</DialogTitle>
                <DialogDescription>
                    Группа «{group.name}» вместе с подгруппами и агрегатами исчезнет из дерева. Все
                    данные сохранятся в базе.
                </DialogDescription>
                <div className="flex justify-end gap-2">
                    <Button variant="outline" disabled={remove.isPending} onClick={close}>
                        Отмена
                    </Button>
                    <Button
                        variant="destructive"
                        disabled={remove.isPending || activity.protected}
                        onClick={() => remove.mutate()}
                    >
                        Подтвердить удаление
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
