import type {ClipboardEvent, KeyboardEvent} from 'react'

/** Ограничивает клавиатурный ввод числового поля, сохраняя клавиши управления. */
export function numericKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return
    if (!/[0-9.,-]/.test(event.key)) event.preventDefault()
}

/** При вставке преобразует десятичную запятую в формат числового поля. */
export function numericPaste(
    event: ClipboardEvent<HTMLInputElement>,
    onValue: (value: string) => void,
) {
    const raw = event.clipboardData.getData('text')
    const value = raw.trim().replace(',', '.')
    if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) {
        event.preventDefault()
    } else if (value !== raw) {
        event.preventDefault()
        onValue(value)
    }
}
