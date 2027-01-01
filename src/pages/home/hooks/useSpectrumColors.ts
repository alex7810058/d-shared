import {useMemo} from 'react'

/** Возвращает вычисленные CSS-цвета для отрисовки кривых на canvas. */
export function useSpectrumColors() {
    return useMemo(() => {
        const styles = getComputedStyle(document.documentElement)
        return Array.from({length: 8}, (_, index) =>
            styles.getPropertyValue(`--spectrum-curve-${index + 1}`).trim(),
        )
    }, [])
}
