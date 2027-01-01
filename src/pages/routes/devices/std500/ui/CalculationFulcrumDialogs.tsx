import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'

import {directionLabel} from '../../../utils/utils'
import type {useCalculationFulcrumDraft} from '../hooks/useCalculationFulcrumDraft'

/** Подтверждает замену занятой опоры и общую запись черновика. */
export function CalculationFulcrumDialogs({
    model,
}: {
    model: ReturnType<typeof useCalculationFulcrumDraft>
}) {
    const duplicate = model.duplicate
    if (duplicate)
        return (
            <Dialog
                open
                onOpenChange={(open) => {
                    if (!open) model.keep()
                }}
            >
                <DialogContent aria-describedby={undefined}>
                    <DialogHeader>
                        <DialogTitle>
                            {duplicate.direction
                                ? `На опоре ${duplicate.fulcrumNo} есть маршрут для направления «${directionLabel(duplicate.direction)}». Заменить?`
                                : `На опоре ${duplicate.fulcrumNo} есть маршрут. Заменить?`}
                        </DialogTitle>
                    </DialogHeader>
                    <DialogFooter>
                        <Button disabled={!model.enabled} onClick={model.replace}>
                            Да
                        </Button>
                        <Button variant="outline" onClick={model.keep}>
                            Нет
                        </Button>
                        <Button variant="outline" onClick={model.keep}>
                            Отмена
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        )
    if (!model.confirming) return null
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) model.dismissSave()
            }}
        >
            <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                    <DialogTitle>Сохранить изменения в базе?</DialogTitle>
                </DialogHeader>
                <DialogFooter>
                    <Button disabled={!model.canSave} onClick={() => void model.save()}>
                        Да
                    </Button>
                    <Button variant="outline" onClick={model.dismissSave}>
                        Нет
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
