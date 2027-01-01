import {useEffect} from 'react'
import {useForm, useWatch} from 'react-hook-form'

import type {EditorForm} from '../../../model/editor-mutation'

/** Хранит неподтверждённые поля формы и сообщает редактору о риске потери ввода. */
export function useStd500Form(initial: EditorForm, setDirty: (dirty: boolean) => void) {
    const form = useForm<EditorForm>({defaultValues: initial, mode: 'onChange'})
    const values = useWatch({control: form.control})
    // isDirty публикуется после асинхронной проверки поля. Защита записи должна
    // реагировать на сам ввод, в том числе на пустое числовое поле (NaN).
    const dirty =
        initial.action !== 'edit-function' &&
        (values.fulcrumNo !== initial.fulcrumNo ||
            values.direction !== initial.direction ||
            values.mode !== initial.mode ||
            values.displayName !== initial.displayName)
    useEffect(() => {
        setDirty(dirty)
        return () => setDirty(false)
    }, [dirty, setDirty])
    return {...form, mode: values.mode ?? initial.mode}
}
