import {zodResolver} from '@hookform/resolvers/zod'
import {useEffect, useState} from 'react'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'

import {repairWorkValues, repairWorkSchema, type RepairWorkEntry} from '../model/repair-work'

/** Заполняет поля работы и показывает первое предупреждение при отправке формы. */
export function useRepairWorkForm(entry: RepairWorkEntry, inDialog?: boolean) {
    const item = 'item' in entry ? entry.item : null
    // После конфликта список обновляется, но черновик остаётся привязан к исходной записи.
    const [original, setOriginal] = useState(item)
    const {register, control, handleSubmit, formState, reset, setFocus} = useForm({
        resolver: zodResolver(repairWorkSchema(entry)),
        values: repairWorkValues(original),
        shouldFocusError: false,
    })
    const {isDirty} = formState
    if (!isDirty && item !== original) setOriginal(item)
    useEffect(() => {
        if (inDialog) setFocus('code')
    }, [inDialog, setFocus])

    return {
        original,
        register,
        control,
        reset: (values?: Parameters<typeof reset>[0]) => reset(values ?? repairWorkValues(item)),
        unchanged: item !== null && !isDirty,
        handleSubmit: (submit: Parameters<typeof handleSubmit>[0]) =>
            handleSubmit(submit, (errors) => {
                toast.warning(errors.name?.message ?? errors.code?.message)
            }),
    }
}
