import {useLayoutEffect} from 'react'
import {useController, useForm} from 'react-hook-form'
import {toast} from 'sonner'

import type {EditorConfigFields} from '../../../model/editor-config'
import {validCalculationFields} from '../model/calculation-function'
import {
    initialCalculationManualFunction,
    type CalculationDirection,
} from '../model/calculation-manual-function'
import type {CalculationStandardFamily} from '../model/calculation-standard-family'
import {Std500CalculationFields} from './Std500CalculationFields'

const formLabel = 'Введите параметры для добавляемой функции'

/** Показывает параметры новой функции или нормализованный черновик. */
export function CalculationManualFunctionForm({
    id,
    direction,
    family,
    disabled,
    preview,
    add,
    onDirtyChange,
}: {
    id: string
    direction: CalculationDirection
    family: CalculationStandardFamily
    disabled: boolean
    preview?: EditorConfigFields
    add: (body: EditorConfigFields) => void
    onDirtyChange: (dirty: boolean) => void
}) {
    const {
        control,
        handleSubmit,
        formState: {isDirty},
    } = useForm({
        defaultValues: {body: initialCalculationManualFunction(direction)},
    })
    const {field} = useController({
        control,
        name: 'body',
        rules: {validate: (body) => validCalculationFields(body, family)},
    })
    useLayoutEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange])
    useLayoutEffect(() => () => onDirtyChange(false), [onDirtyChange])

    return (
        <form
            id={id}
            noValidate
            aria-label={formLabel}
            onSubmit={handleSubmit(
                ({body}) => add(body),
                () => toast.warning('Проверьте числовые параметры расчётной функции.'),
            )}
        >
            <Std500CalculationFields
                body={preview ?? field.value}
                family={family}
                disabled={disabled}
                onChange={field.onChange}
                adding
            />
        </form>
    )
}
