import {Controller, useForm} from 'react-hook-form'

import {SelectField} from '@/shared/ui/select-field'

import type {Std500Direction} from '../../../model/editor-mutation'
import {directionLabel} from '../../../utils/utils'

const directionOptions = (['Horz', 'Vert', 'Axial'] as const).map((value) => ({
    value,
    label: directionLabel(value),
}))
export const calculationDirectionAddLabel = 'Добавить маршрут направления'

/** Выбирает направление для штатного набора на открытой опоре. */
export function CalculationDirectionForm({
    id,
    fulcrumNo,
    disabled,
    choose,
}: {
    id: string
    fulcrumNo: number
    disabled: boolean
    choose: (fulcrumNo: number, direction: Std500Direction) => void
}) {
    const {control, handleSubmit} = useForm<{direction: Std500Direction}>({
        defaultValues: {direction: 'Horz'},
    })
    const directionId = `${id}-direction`
    return (
        <form
            id={id}
            aria-labelledby={`${id}-title`}
            onSubmit={handleSubmit(({direction}) => {
                if (!disabled) choose(fulcrumNo, direction)
            })}
            className="@container max-w-180 space-y-4 p-5"
        >
            <h2 id={`${id}-title`} className="text-lg font-semibold">
                Маршрут направления измерения для опоры {fulcrumNo}
            </h2>
            <div className="grid items-center gap-x-4 gap-y-1 text-sm @md:grid-cols-[2fr_3fr]">
                <label htmlFor={directionId}>Выберите направление измерения</label>
                <Controller
                    name="direction"
                    control={control}
                    render={({field}) => (
                        <SelectField
                            id={directionId}
                            value={field.value}
                            onValueChange={field.onChange}
                            options={directionOptions}
                            disabled={disabled}
                            className="w-full min-w-0"
                        />
                    )}
                />
            </div>
        </form>
    )
}
