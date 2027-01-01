import {useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {toast} from 'sonner'

import {hasBearingTypeName, useCreateBearingType} from '@/features/bearing-editor'

/** Добавляет вид выбранной фирмы и сохраняет введённое название при ошибке. */
export function useFirmBearingTypeForm(catalogId: number, firmId: number, existingNames: string[]) {
    const [open, setOpen] = useState(false)
    const createType = useCreateBearingType()
    const {control, register, handleSubmit, reset, formState} = useForm({defaultValues: {name: ''}})
    const name = useWatch({control, name: 'name'})
    const pending = formState.isSubmitting || createType.isPending

    function changeOpen(next: boolean) {
        if (pending) return
        if (!next) reset()
        setOpen(next)
    }

    const submit = handleSubmit(async ({name}) => {
        const trimmed = name.trim()
        if (!trimmed || createType.isPending) return
        if (hasBearingTypeName(trimmed, existingNames)) {
            toast.warning('У этой фирмы уже есть вид с таким названием')
            return
        }

        try {
            await createType.mutateAsync({name: trimmed, catalogId, firmId})
            reset()
            setOpen(false)
        } catch {
            toast.error('Не удалось создать вид подшипника. Попробуйте ещё раз.')
        }
    })

    return {open, changeOpen, submit, nameField: register('name'), pending, canSave: !!name.trim()}
}
