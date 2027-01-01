import {zodResolver} from '@hookform/resolvers/zod'
import {useForm} from 'react-hook-form'

import {reportDetailsSchema, type ReportDetails} from '@/entities/application-settings'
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

const fields = [
    ['userName', 'ФИО'],
    ['userPosition', 'Должность'],
] as const

export function ReportDetailsDialog({
    details,
    save,
    close,
}: {
    details: ReportDetails
    save: (values: ReportDetails) => void
    close: () => void
}) {
    const {register, handleSubmit} = useForm<ReportDetails>({
        resolver: zodResolver(reportDetailsSchema),
        defaultValues: details,
    })
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) close()
            }}
        >
            <DialogContent className="max-h-[95dvh] overflow-y-auto sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Параметры отчётов</DialogTitle>
                    <DialogDescription className="sr-only">
                        Подпись исполнителя в протоколе
                    </DialogDescription>
                </DialogHeader>
                <form
                    onSubmit={handleSubmit((values) => {
                        save(values)
                        close()
                    })}
                    className="grid gap-3"
                >
                    {fields.map(([key, label]) => (
                        <label
                            key={key}
                            htmlFor={key}
                            className="grid items-center gap-2 sm:grid-cols-[7rem_1fr]"
                        >
                            {label}
                            <Input id={key} {...register(key)} maxLength={255} className="h-8" />
                        </label>
                    ))}
                    <DialogFooter className="pt-3">
                        <Button type="button" size="sm" variant="outline" onClick={close}>
                            Отмена
                        </Button>
                        <Button type="submit" size="sm">
                            Сохранить
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
