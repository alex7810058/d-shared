import {useState, type KeyboardEvent} from 'react'

import {initialSpectrumSpacing} from '../model/spectrum-display'

/** Меняет расстояние между кривыми каскада по сочетанию Shift со стрелками. */
export function useSpectrumSpacing(enabled: boolean) {
    const [spacing, setSpacing] = useState(initialSpectrumSpacing)

    function changeSpacing(event: KeyboardEvent<HTMLDivElement>) {
        if (!event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
        event.preventDefault()
        const increment = event.key === 'ArrowUp' ? 2 : -2
        setSpacing((current) => Math.min(50, Math.max(2, current + increment)))
    }

    return {spacing, setSpacing, spacingShortcut: enabled ? changeSpacing : undefined}
}
