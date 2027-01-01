import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {useRouteEditor} from '../hooks/useRouteEditor'

export function RouteReloadDialog({model}: {model: ReturnType<typeof useRouteEditor>}) {
    return (
        <Dialog open={model.confirmReload} onOpenChange={model.setConfirmReload}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Загрузить сохранённую версию?</DialogTitle>
                    <DialogDescription>
                        Редактор загрузит сохранённую версию маршрута. Несохранённые изменения будут
                        отменены.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="outline" onClick={() => model.setConfirmReload(false)}>
                        Оставить изменения
                    </Button>
                    <Button disabled={model.saving} onClick={model.reloadConfirmed}>
                        Загрузить и заменить
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
