import {zodResolver} from '@hookform/resolvers/zod'
import {useEffect, useState} from 'react'
import {useForm} from 'react-hook-form'
import {z} from 'zod'

import {parameterNumber} from '../utils/parameter-number'
import type {HighLimitControl} from './useParameterHighLimit'

const schema = z.object({value: parameterNumber, wholeUnit: z.boolean()})

/** Окончание ввода открывает выбор срока действия, пустая строка восстанавливает значение по умолчанию. */
export function useHighLimitInput(
    control: HighLimitControl,
    saved: number | null,
    close: () => void,
) {
    const value = control.value ?? saved
    const [confirm, setConfirm] = useState(false)
    const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
        resolver: zodResolver(schema),
        defaultValues: {
            value: value === null ? '' : String(value).replace('.', ','),
            wholeUnit: false,
        },
    })
    const {setFocus} = form
    useEffect(() => setFocus('value', {shouldSelect: true}), [setFocus])
    const finish = () => {
        const result = schema.safeParse(form.getValues())
        if (!result.success) return close()
        setConfirm(true)
    }
    const save = (temporary: boolean) =>
        form.handleSubmit(({value, wholeUnit}) => {
            control.change({value, wholeUnit, temporary})
            close()
        })
    return {confirm, form, finish, save}
}
