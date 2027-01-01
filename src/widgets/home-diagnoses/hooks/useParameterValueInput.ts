import {zodResolver} from '@hookform/resolvers/zod'
import {useEffect} from 'react'
import {useForm} from 'react-hook-form'
import {z} from 'zod'

import {parameterNumber} from '../utils/parameter-number'

const schema = z.object({value: parameterNumber})

/** Завершает временную правку без подтверждения. Пустой и ошибочный ввод оставляет прежнее число. */
export function useParameterValueInput(
    current: number | null,
    change: (value: number) => void,
    close: () => void,
) {
    const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
        resolver: zodResolver(schema),
        defaultValues: {value: current === null ? '' : String(current).replace('.', ',')},
    })
    const {setFocus} = form
    useEffect(() => setFocus('value', {shouldSelect: true}), [setFocus])
    const finish = () => {
        const result = schema.safeParse(form.getValues())
        if (result.success && result.data.value !== null) change(result.data.value)
        close()
    }
    return {field: form.register('value'), finish}
}
