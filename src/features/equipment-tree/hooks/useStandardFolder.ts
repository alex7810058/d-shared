import {useState} from 'react'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'

import {standardActions} from '../api/standard-actions'

/** Создаёт папку каталога эталонов и сохраняет форму при ошибке. */
export function useStandardFolder(
    parent: string | null,
    close: () => void,
    refresh: (id: string) => void,
) {
    const form = useForm<{name: string}>({defaultValues: {name: ''}})
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    async function submit({name}: {name: string}) {
        setBusy(true)
        setError('')
        try {
            const created = await standardActions.createCategory(parent, name)
            refresh('placement:standard:' + created.id)
            close()
            toast.success('Папка эталонов создана.')
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Не удалось создать папку')
        } finally {
            setBusy(false)
        }
    }
    return {form, error, busy, submit}
}
