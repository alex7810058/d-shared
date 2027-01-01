import {useId} from 'react'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'

function parseNumber(text: string) {
    if (text.trim() === '') return undefined
    const number = Number(text.trim().replace(',', '.'))
    return Number.isFinite(number) ? number : undefined
}

/** Изменяет оборотную частоту и порог после подтверждения оператором. */
export function SpectrumPeakParametersDialog({
    frequency,
    threshold,
    onApply,
    onClose,
    onCloseAutoFocus,
}: {
    frequency: number | undefined
    threshold: number
    onApply: (frequency: number | undefined, threshold: number) => void
    onClose: () => void
    onCloseAutoFocus: (event: Event) => void
}) {
    const frequencyId = useId()
    const thresholdId = useId()
    const {register, handleSubmit, formState} = useForm<{frequency: string; threshold: string}>({
        defaultValues: {
            frequency: frequency === undefined ? '' : String(frequency).replace('.', ','),
            threshold: String(threshold).replace('.', ','),
        },
    })

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Изменение параметров анализатора спектров</DialogTitle>
                    <DialogDescription>Параметры применяются к анализу пиков.</DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={handleSubmit(
                        ({frequency: frequencyText, threshold: thresholdText}) => {
                            const nextFrequency = parseNumber(frequencyText)
                            const nextThreshold = parseNumber(thresholdText)
                            if (nextThreshold === undefined) return
                            onApply(
                                nextFrequency === frequency ? undefined : nextFrequency,
                                nextThreshold,
                            )
                            onClose()
                        },
                        (errors) =>
                            toast.warning(
                                errors.frequency
                                    ? 'Введите положительную оборотную частоту'
                                    : 'Введите порог отношения амплитуды к фону числом',
                            ),
                    )}
                >
                    <div className="grid gap-2">
                        <Label htmlFor={frequencyId}>Оборотная частота F₀, Гц</Label>
                        <Input
                            id={frequencyId}
                            inputMode="decimal"
                            aria-invalid={Boolean(formState.errors.frequency)}
                            {...register('frequency', {
                                validate: (text) =>
                                    (parseNumber(text) ?? 0) > 0 ||
                                    (frequency === undefined && text.trim() === ''),
                            })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor={thresholdId}>Порог отношения амплитуды к фону</Label>
                        <Input
                            id={thresholdId}
                            inputMode="decimal"
                            aria-invalid={Boolean(formState.errors.threshold)}
                            {...register('threshold', {
                                validate: (text) => parseNumber(text) !== undefined,
                            })}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Отмена
                        </Button>
                        <Button type="submit">ОК</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
