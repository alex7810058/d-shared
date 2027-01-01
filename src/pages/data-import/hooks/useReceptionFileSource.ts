import {useId, useState, type ChangeEvent} from 'react'

/** Открывает системный диалог и передаёт выбранный файл в обработчик приёма. */
export function useReceptionFilePicker(loadFile: (file: File) => void) {
    const id = useId()

    function pick() {
        document.getElementById(id)?.click()
    }

    function onChange(event: ChangeEvent<HTMLInputElement>) {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) loadFile(file)
    }

    return {pick, input: {id, onChange}}
}

/** Связывает выбор источника СТД со штатным диалогом открытия файла. */
export function useStdReceptionFileSource(supported: boolean, loadFile: (file: File) => void) {
    const [fileSelected, select] = useState(false)
    const {pick, input} = useReceptionFilePicker(loadFile)
    const selected = supported && fileSelected
    return {selected, pick, fileSource: supported ? {selected, select, input, pick} : undefined}
}
