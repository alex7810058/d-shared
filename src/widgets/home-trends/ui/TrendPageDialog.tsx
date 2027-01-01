import {zodResolver} from '@hookform/resolvers/zod'
import {Controller, useForm} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {Select, SelectTrigger, SelectValue, SelectItem, SelectContent} from '@/shared/ui/select'

import {marginRange, pageSchema, sheets, type TrendPage} from '../model/trend-page'

const margins = [
    ['left', 'Слева'],
    ['right', 'Справа'],
    ['top', 'Сверху'],
    ['bottom', 'Снизу'],
] as const

/** Настраивает печать графика в текущем рабочем окне. */
export function TrendPageDialog({
    page,
    onSave,
    onClose,
}: {
    page: TrendPage
    onSave: (page: TrendPage) => void
    onClose: () => void
}) {
    const {
        register,
        control,
        handleSubmit,
        formState: {errors},
    } = useForm<TrendPage>({resolver: zodResolver(pageSchema), defaultValues: page})
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose()
            }}
        >
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Настройка печати трендов</DialogTitle>
                    <DialogDescription>
                        Размер листа, ориентация и поля в миллиметрах
                    </DialogDescription>
                </DialogHeader>
                <form noValidate onSubmit={handleSubmit(onSave)} className="grid gap-4">
                    <Controller
                        control={control}
                        name="size"
                        render={({field}) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                                <SelectTrigger aria-label="Размер листа" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.entries(sheets).map(([name, [w, h]]) => (
                                        <SelectItem key={name} value={name}>
                                            {name} · {w} × {h} мм
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    />
                    <Controller
                        control={control}
                        name="orientation"
                        render={({field}) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                                <SelectTrigger aria-label="Ориентация" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="portrait">Книжная</SelectItem>
                                    <SelectItem value="landscape">Альбомная</SelectItem>
                                </SelectContent>
                            </Select>
                        )}
                    />
                    <div className="grid grid-cols-2 gap-3">
                        {margins.map(([key, label]) => (
                            <label key={key} className="grid gap-1 text-sm">
                                {label}
                                <Input
                                    type="number"
                                    {...marginRange}
                                    aria-invalid={!!errors[key]}
                                    {...register(key, {valueAsNumber: true})}
                                />
                            </label>
                        ))}
                    </div>
                    {Object.keys(errors).length > 0 && (
                        <p role="alert" className="text-destructive text-sm">
                            Укажите целые значения полей от {marginRange.min} до {marginRange.max}{' '}
                            мм.
                        </p>
                    )}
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
