import {create} from 'zustand'

type SchemeKind = 'functional' | 'cinematic'

const key = 'diez.scheme.kind'
function readKind() {
    try {
        const value = localStorage.getItem(key)
        if (value === 'functional' || value === 'cinematic') return value
    } catch {
        // При запрете хранилища выбор остаётся в памяти.
    }
    return null
}

/** Сохраняет выбор вида схемы при переходе между разделами приложения. */
export const useSchemeSelection = create<{
    kind: SchemeKind | null
    select: (kind: SchemeKind) => void
}>((set) => ({
    kind: readKind(),
    select: (kind) => {
        set({kind})
        try {
            localStorage.setItem(key, kind)
        } catch {
            // В приватном режиме запись может быть запрещена.
        }
    },
}))
