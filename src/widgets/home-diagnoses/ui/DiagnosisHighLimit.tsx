import {useId, useState} from 'react'
import {Controller} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'

import {useHighLimitInput} from '../hooks/useHighLimitInput'
import type {HighLimitControl} from '../hooks/useParameterHighLimit'

type Props = {name: string; saved: number | null; label: string; control: HighLimitControl}

export function DiagnosisHighLimit({name, saved, label, control}: Props) {
    const [editing, setEditing] = useState(false)
    if (editing)
        return (
            <LimitEditor
                name={name}
                control={control}
                saved={saved}
                close={() => setEditing(false)}
            />
        )
    const mode = control.temporary ? 'на текущий сеанс' : 'постоянно'
    const hint =
        control.value === null
            ? 'По умолчанию'
            : control.value.toLocaleString('ru-RU') + ' (' + mode + ')'
    return (
        <Button
            variant="ghost"
            className="h-auto min-w-5 flex-col items-end gap-0 p-0 text-[length:inherit] font-normal tabular-nums hover:bg-transparent hover:text-current"
            onClick={() => setEditing(true)}
            aria-label={'Верхняя уставка ' + name}
            title={'Изменить верхнюю уставку для следующих расчётов. ' + hint}
        >
            <span>{label || '—'}</span>
            {control.value !== null && (
                <span className="text-blue-80 text-xs">
                    {control.value.toLocaleString('ru-RU')} *
                </span>
            )}
        </Button>
    )
}

function LimitEditor({name, saved, control, close}: Omit<Props, 'label'> & {close: () => void}) {
    const {confirm, form, finish, save} = useHighLimitInput(control, saved, close)
    const wholeUnitId = useId()
    const field = form.register('value')
    if (!confirm)
        return (
            <Input
                {...field}
                inputMode="decimal"
                aria-label={'Верхняя уставка ' + name}
                className="h-6 w-24 px-1 text-right"
                onBlur={finish}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault()
                        finish()
                    }
                    if (event.key === 'Escape') {
                        event.preventDefault()
                        event.stopPropagation()
                        close()
                    }
                }}
            />
        )
    const reset = form.getValues('value').trim() === ''
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) close()
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {reset
                            ? 'Подтвердите восстановление уставки'
                            : 'Подтвердите сохранение уставки'}
                    </DialogTitle>
                    <DialogDescription>
                        {name}.{' '}
                        {reset
                            ? 'Восстановить значение уставки по умолчанию?'
                            : 'Новую уставку ' +
                              form.getValues('value') +
                              ' можно сохранить постоянно или на текущий сеанс работы.'}
                    </DialogDescription>
                </DialogHeader>
                <Controller
                    control={form.control}
                    name="wholeUnit"
                    render={({field}) => (
                        <label htmlFor={wholeUnitId} className="flex items-center gap-2">
                            <Checkbox
                                id={wholeUnitId}
                                checked={field.value}
                                onCheckedChange={field.onChange}
                            />
                            Для всего агрегата
                        </label>
                    )}
                />
                <DialogFooter>
                    <Button onClick={() => void save(false)()}>{reset ? 'ОК' : 'Постоянно'}</Button>
                    {!reset && (
                        <Button variant="outline" onClick={() => void save(true)()}>
                            Временно
                        </Button>
                    )}
                    <Button variant="outline" onClick={close}>
                        Отмена
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
