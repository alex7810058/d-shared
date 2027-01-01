import {zodResolver} from '@hookform/resolvers/zod'
import {useEffect, useState} from 'react'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'
import {z} from 'zod'

import type {DiagnosisRun} from '../model/diagnosis'
import {useDiagnosisArchive} from './useDiagnosisArchive'

const schema = z.object({comment: z.string()})

/** Сохраняет правку при переходе к другой записи и при подтверждении выбора. */
export function useArchiveEditor(
    uid: number,
    runs: DiagnosisRun[],
    onDelete: (id: number) => void,
) {
    const archive = useDiagnosisArchive(uid)
    const [selectedId, setSelectedId] = useState<number | null>(null)
    const [deleting, setDeleting] = useState(false)
    const selected = runs.find((row) => row.id === selectedId)
    const form = useForm<z.infer<typeof schema>>({
        resolver: zodResolver(schema),
        defaultValues: {comment: ''},
    })
    const {getFieldState, reset: resetForm} = form
    // Подтверждённый ID может появиться раньше истории с текстом комментария.
    useEffect(() => {
        if (selected?.id !== undefined && !getFieldState('comment').isDirty)
            resetForm({comment: selected.comment ?? ''})
    }, [selected?.id, selected?.comment, getFieldState, resetForm])

    function reset(run?: DiagnosisRun) {
        const current = runs.find((row) => row.id === run?.id)
        form.reset({comment: current?.comment ?? ''})
        setSelectedId(run?.id ?? null)
        setDeleting(false)
    }
    async function save() {
        if (archive.pending) return false
        if (!selected) {
            if (selectedId !== null && form.getFieldState('comment').isDirty)
                toast.warning(
                    `Диагноз № ${selectedId} отсутствует в архиве. Скопируйте комментарий перед отменой.`,
                )
            return false
        }
        if (!form.getFieldState('comment').isDirty) return true
        const {comment} = schema.parse(form.getValues())
        if (!(await archive.setComment(selected, comment))) return false
        form.reset({comment: comment.trimEnd()})
        return true
    }
    async function select(run: DiagnosisRun) {
        if (run.id === selectedId || archive.pending) return
        if (!form.getFieldState('comment').isDirty || (await save())) reset(run)
    }
    async function remove() {
        if (!selected || !(await archive.remove(selected))) return
        onDelete(selected.id)
        reset()
    }
    return {
        ...archive,
        selected,
        missingId: !selected && form.getFieldState('comment').isDirty ? selectedId : null,
        select,
        save,
        reset,
        form,
        deleting,
        setDeleting,
        remove,
    }
}
