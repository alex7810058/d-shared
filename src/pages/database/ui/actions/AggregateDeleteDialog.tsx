import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'

import {useAggregateDeletion} from '../../hooks/useAggregateDeletion'
import {useAggregateEditorActivity} from '../../model/editor-activity'

export function AggregateDeleteDialog({id, close}: {id: number; close: () => void}) {
    const activity = useAggregateEditorActivity()
    const remove = useAggregateDeletion(id, close)
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !remove.isPending) close()
            }}
        >
            <DialogContent showCloseButton={!remove.isPending}>
                <DialogTitle>Удаление агрегата</DialogTitle>
                <DialogDescription>Агрегат будет удалён.</DialogDescription>
                {remove.isError && <p role="alert">Не удалось удалить агрегат.</p>}
                {activity.protected && (
                    <output>Сначала сохраните или отмените изменения агрегата.</output>
                )}
                <div className="flex justify-end gap-2">
                    <Button variant="outline" disabled={remove.isPending} onClick={close}>
                        Отмена
                    </Button>
                    <Button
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
