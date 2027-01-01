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

export function StandardRouteDialog({
    model,
    device = 'СТД-500',
}: {
    model: ReturnType<typeof useRouteEditor>
    device?: string
}) {
    const empty = model.draft.items.length === 0
    return (
        <Dialog open={model.confirmStandard} onOpenChange={model.setConfirmStandard}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {empty
                            ? `Маршрут ${device} отсутствует. Создать?`
                            : `Маршрут ${device} существует. Заменить?`}
                    </DialogTitle>
                    <DialogDescription>
                        {empty
                            ? 'Будет создан стандартный набор функций.'
                            : 'Текущий состав маршрута будет заменён стандартным набором функций.'}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="outline" onClick={() => model.setConfirmStandard(false)}>
                        Оставить текущий
                    </Button>
                    <Button onClick={() => void model.applyStandardConfirmed()}>Применить</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
