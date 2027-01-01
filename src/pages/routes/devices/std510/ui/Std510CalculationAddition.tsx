import {useLayoutEffect} from 'react'
import {useController, useForm} from 'react-hook-form'

import {cn} from '@/shared/lib/utils'

import {routeFunctionPanel} from '../../../ui/route-function-layout'
import type {CalculationSignal} from '../model/std510-calculation'
import {Std510CalculationFields} from './Std510CalculationFields'

/** Редактирует параметры функции выбранного направления до её добавления в маршрут. */
export function Std510CalculationAddition({
    id,
    initial,
    disabled,
    add,
    onDirtyChange,
}: {
    id: string
    initial: CalculationSignal
    disabled: boolean
    add: (signal: CalculationSignal) => void
    onDirtyChange: (dirty: boolean) => void
}) {
    const {
        control,
        handleSubmit,
        formState: {isDirty},
    } = useForm({defaultValues: {signal: initial}})
    const {field} = useController({control, name: 'signal'})
    useLayoutEffect(() => {
        onDirtyChange(isDirty)
    }, [isDirty, onDirtyChange])

    return (
        <form
            id={id}
            noValidate
            aria-label="Добавление функции расчета"
            className={cn(routeFunctionPanel, 'pt-0')}
            onSubmit={handleSubmit(({signal}) => add(signal))}
        >
            <Std510CalculationFields
                signal={field.value}
                disabled={disabled}
                onChange={field.onChange}
                adding
            />
        </form>
    )
}
