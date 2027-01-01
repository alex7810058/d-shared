import {useState} from 'react'

/** Читает сохранённое значение справочника из локального профиля. */
export function readCatalogPreference(key: string): string | null {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

/** Сохраняет выбор или очищает его при сбросе. */
export function writeCatalogPreference(key: string, value: string | null): void {
    try {
        if (value) localStorage.setItem(key, value)
        else localStorage.removeItem(key)
    } catch {
        // Справочник остаётся доступным при отключённом хранилище.
    }
}

/** Хранит фильтр локально и восстанавливает его при повторном открытии справочника. */
export function useCatalogFilter(key?: string) {
    const [value, setValue] = useState(() => (key ? (readCatalogPreference(key) ?? '') : ''))
    function change(next: string) {
        setValue(next)
        if (key) writeCatalogPreference(key, next)
    }
    return [value, change] as const
}
