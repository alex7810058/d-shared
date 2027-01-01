import {useForm, useWatch} from 'react-hook-form'

/** Хранит локальный выбор файлов и показывает их состав без имитации декодирования измерений. */
export function useImportFiles() {
    const {register, control} = useForm<{files: FileList}>()
    const selected = useWatch({control, name: 'files'})
    const files = Array.from(selected ?? []).map((file) => ({
        name: file.name,
        size: Math.ceil(file.size / 1024),
    }))
    return {register, files}
}
