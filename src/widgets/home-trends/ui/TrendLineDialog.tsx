import {zodResolver} from '@hookform/resolvers/zod'
import {useId} from 'react'
import {Controller, useForm} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Label} from '@/shared/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

import {lineColors, lineSchema, lineStyles, type LineStyle} from '../model/trend-line-styles'

function sample(color: string) {
    return (
        <span
            aria-hidden="true"
            className="size-3 rounded-sm border border-black/15"
            style={{backgroundColor: color}}
        />
    )
}

/** Меняет оформление основной линии и цвет её производных. */
export function TrendLineDialog({
    label,
    color,
    initial,
    onSave,
    onClose,
}: {
    label: string
    color: string
    initial?: LineStyle
    onSave: (value: LineStyle) => void
    onClose: () => void
}) {
    const {control, handleSubmit} = useForm<LineStyle>({
        resolver: zodResolver(lineSchema),
        defaultValues: initial ?? {color: '', style: 'Сплошная'},
    })
    const colorId = useId()
    const styleId = useId()
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose()
            }}
        >
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Свойства линии тренда</DialogTitle>
                    <DialogDescription className="pt-2 wrap-anywhere">{label}</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSave)} className="grid gap-4">
                    <div className="grid grid-cols-[auto_1fr] items-center gap-3">
                        <Label htmlFor={colorId}>Цвет линии</Label>
                        <Controller
                            control={control}
                            name="color"
                            render={({field}) => (
                                <Select value={field.value} onValueChange={field.onChange}>
                                    <SelectTrigger id={colorId} className="w-full">
                                        <SelectValue placeholder={<>{sample(color)}Текущий</>} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(lineColors).map(([name, value]) => (
                                            <SelectItem key={name} value={name}>
                                                {sample(value)}
                                                {name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        <Label htmlFor={styleId}>Стиль линии</Label>
                        <Controller
                            control={control}
                            name="style"
                            render={({field}) => (
                                <Select value={field.value} onValueChange={field.onChange}>
                                    <SelectTrigger id={styleId} className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.keys(lineStyles).map((name) => (
                                            <SelectItem key={name} value={name}>
                                                {name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="submit">ОК</Button>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Отмена
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
