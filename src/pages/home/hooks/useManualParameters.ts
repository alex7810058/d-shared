import {zodResolver} from '@hookform/resolvers/zod'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'
import type {z} from 'zod'

import {manualFormSchema, type ManualInput, type ManualValue} from '../model/diagnosis-manual-input'
import {initialManualValues, submittedManualValues} from '../utils/manual-parameters'

/** Собирает заполненные позиции диалога. Пустое поле не подменяет отсутствие значения нулём. */
export function useManualParameters(
    fields: ManualInput[],
    onConfirm: (values: ManualValue[]) => void,
) {
    const form = useForm<
        z.input<typeof manualFormSchema>,
        unknown,
        z.output<typeof manualFormSchema>
    >({
        defaultValues: {values: initialManualValues(fields)},
        resolver: zodResolver(manualFormSchema),
    })
    const submit = form.handleSubmit(
        ({values}) => onConfirm(submittedManualValues(fields, values)),
        (errors) => {
            const first = errors.values?.find?.((error) => error?.message)
            if (first?.message) toast.warning(first.message)
        },
    )
    return {submit, register: form.register, errors: form.formState.errors.values}
}
