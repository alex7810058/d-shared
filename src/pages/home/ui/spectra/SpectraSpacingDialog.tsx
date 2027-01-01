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

/** Изменяет заданный шаг между спектрами без применения до подтверждения. */
export function SpectraSpacingDialog({
    value,
    onApply,
    onClose,
    onCloseAutoFocus,
}: {
    value: number
    onApply: (value: number) => void
    onClose: () => void
    onCloseAutoFocus?: (event: Event) => void
}) {
    const {register, handleSubmit, formState} = useForm<{spacing: number}>({
        defaultValues: {spacing: value},
    })

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Установка шага по оси Z</DialogTitle>
                    <DialogDescription>Введите целое число от 2 до 50 пикселей.</DialogDescription>
                </DialogHeader>
                <form
                    noValidate
                    className="grid gap-4"
                    onSubmit={handleSubmit(
                        ({spacing}) => {
                            onApply(spacing)
                            onClose()
                        },
                        () => toast.warning('Введите целый шаг от 2 до 50 пикселей'),
                    )}
                >
                    <div className="grid gap-2">
                        <Label htmlFor="spectrum-z-step">Шаг по оси Z, пикселей</Label>
                        <Input
                            id="spectrum-z-step"
                            type="number"
                            min={2}
                            max={50}
                            step={1}
                            aria-invalid={Boolean(formState.errors.spacing)}
                            {...register('spacing', {
                                valueAsNumber: true,
                                validate: (number) =>
                                    Number.isInteger(number) && number >= 2 && number <= 50,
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
