import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
} from '@/shared/ui/dialog'

export function SchemeSaveDialog({
    saving,
    save,
    discard,
    cancel,
}: {
    saving: boolean
    save: () => void
    discard: () => void
    cancel: () => void
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && !saving && cancel()}>
            <DialogContent showCloseButton={false}>
                <DialogTitle>Схема агрегата</DialogTitle>
                <DialogDescription>Вы изменили схему агрегата. Сохранить её?</DialogDescription>
                <DialogFooter>
                    <Button disabled={saving} onClick={save}>
                        Да
                    </Button>
                    <Button variant="outline" disabled={saving} onClick={discard}>
                        Нет
                    </Button>
                    <Button variant="outline" disabled={saving} onClick={cancel}>
                        Отмена
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
