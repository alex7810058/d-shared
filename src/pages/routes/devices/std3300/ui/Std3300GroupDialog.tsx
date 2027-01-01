import {useId} from 'react'
import {Controller, useForm} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import {directionLabel} from '../../../utils/utils'
import {std3300Directions, type Std3300FormFields} from '../model/std3300-form'

export function Std3300GroupDialog({
    group,
    busy,
    onCancel,
    onSubmit,
}: {
    group: {scope: 'fulcrum' | 'direction'; fulcrumNo: number}
    busy: boolean
    onCancel: () => void
    onSubmit: (fulcrumNo: number, direction: Std3300FormFields['direction']) => void
}) {
    const id = useId()
    const {register, control, handleSubmit} = useForm({
        defaultValues: {
            fulcrumNo: group.fulcrumNo,
            direction: 'Horz' as Std3300FormFields['direction'],
        },
    })
    const fulcrum = group.scope === 'fulcrum'
    return (
        <Dialog open onOpenChange={(open) => !open && !busy && onCancel()}>
            <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                    <DialogTitle>{fulcrum ? 'Добавить опору' : 'Добавить направление'}</DialogTitle>
                </DialogHeader>
                <form
                    onSubmit={handleSubmit(({fulcrumNo, direction}) =>
                        onSubmit(fulcrumNo, direction),
                    )}
                    className="space-y-4"
                >
                    {fulcrum ? (
                        <label className="grid gap-2" htmlFor={id + 'fulcrum'}>
                            Номер опоры
                            <Input
                                aria-label="Номер опоры"
                                id={id + 'fulcrum'}
                                type="number"
                                min={1}
                                max={1000}
                                step={1}
                                disabled={busy}
                                {...register('fulcrumNo', {
                                    valueAsNumber: true,
                                    required: true,
                                    min: 1,
                                    max: 1000,
                                    validate: Number.isInteger,
                                })}
                            />
                        </label>
                    ) : (
                        <Controller
                            name="direction"
                            control={control}
                            render={({field}) => (
                                <label className="grid gap-2" htmlFor={id + 'direction'}>
                                    Направление
                                    <SelectField
                                        aria-label="Направление"
                                        id={id + 'direction'}
                                        value={field.value}
                                        disabled={busy}
                                        options={std3300Directions.map((direction) => ({
                                            value: direction,
                                            label: directionLabel(direction),
                                        }))}
                                        onValueChange={field.onChange}
                                    />
                                </label>
                            )}
                        />
                    )}
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
                            Отмена
                        </Button>
                        <Button type="submit" disabled={busy}>
                            Добавить
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
