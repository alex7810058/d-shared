import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {useCalculationStandardCreate} from '../hooks/useCalculationStandardCreate'
import {calculationStandardDeviceLabel} from '../model/calculation-standard-family'

/** Показывает предложение создать стандарт и состояние загрузки исходного маршрута. */
export function CalculationStandardCreateDialog({
    model,
}: {
    model: ReturnType<typeof useCalculationStandardCreate>
}) {
    if (model.sourcePending)
        return <DataState tone="loading" title="Загрузка измерительного маршрута…" />
    if (model.sourceError)
        return (
            <DataState
                tone="error"
                title="Не удалось загрузить измерительный маршрут"
                action={
                    <Button variant="outline" onClick={() => void model.retrySource()}>
                        Повторить загрузку
                    </Button>
                }
            />
        )
    const {family} = model
    if (!family) return null
    if (model.capabilityPending)
        return <DataState tone="loading" title="Проверка доступности создания маршрута…" />
    if (model.capabilityMissing)
        return (
            <DataState
                tone="partial"
                title={`Создание расчётного маршрута ${calculationStandardDeviceLabel(family)} недоступно на сервере`}
            />
        )
    if (!model.available) return null
    return (
        <Dialog
            open={model.confirming}
            onOpenChange={(open) => {
                if (!open) model.close()
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Маршрут расчёта отсутствует. Создать?</DialogTitle>
                    <DialogDescription>Измерительный маршрут: {model.sourceName}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button disabled={model.busy} onClick={() => void model.apply()}>
                        Да
                    </Button>
                    <Button variant="outline" disabled={model.busy} onClick={model.close}>
                        Нет
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
