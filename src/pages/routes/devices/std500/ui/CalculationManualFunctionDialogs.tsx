import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'

import {directionLabel} from '../../../utils/utils'
import type {useCalculationManualFunction} from '../hooks/useCalculationManualFunction'
import {Std500CoverageDialog} from './Std500CoverageDialog'

/** Подтверждает замену совпавшей функции, вариант покрытия и запись черновика. */
export function CalculationManualFunctionDialogs({
    model,
}: {
    model: ReturnType<typeof useCalculationManualFunction>
}) {
    if (model.coverage)
        return (
            <Std500CoverageDialog
                coverage={model.coverage}
                family={model.family}
                staging={model.staging}
                cancel={model.staging ? model.reject : model.cancel}
                save={model.chooseCoverage}
            />
        )
    const duplicate = model.duplicate
    if (!duplicate && !model.confirming) return null
    const dismiss = duplicate ? model.reject : model.dismissSave
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) dismiss()
            }}
        >
            <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                    <DialogTitle>
                        {duplicate
                            ? `На опоре ${duplicate.fulcrumNo}, направление «${directionLabel(duplicate.direction)}», есть такая функция. Заменить?`
                            : 'Сохранить изменения в базе?'}
                    </DialogTitle>
                </DialogHeader>
                <DialogFooter>
                    <Button
                        disabled={!model.enabled}
                        onClick={duplicate ? model.replace : model.confirmSave}
                    >
                        Да
                    </Button>
                    <Button variant="outline" onClick={dismiss}>
                        Нет
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
