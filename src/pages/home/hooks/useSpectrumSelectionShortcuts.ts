import {useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent} from 'react'

import type {SpectraEntry} from '@/features/measurement-selection'

/** Управляет порядком кривых и переключением активного спектра с клавиатуры. */
export function useSpectrumSelectionShortcuts<T extends {key: string}>(
    curves: T[],
    entries: SpectraEntry[],
    activeKey: string,
    onSelectEntry: (key: string) => void,
    onToggleLegend: () => void,
    labels = {upper: 'Маркер спектра', lower: 'Маркер выбранных спектров'},
) {
    const container = useRef<HTMLDivElement>(null)
    const [order, setOrder] = useState<string[]>([])
    const restoreUpperFocus = useRef(false)

    const orderedKeys = useMemo(() => {
        const keys = entries.map(({key}) => key)
        const retained = order.filter((key) => keys.includes(key))
        const next = [...retained, ...keys.filter((key) => !retained.includes(key))]
        const index = next.indexOf(activeKey)
        if (index > 0) next.unshift(...next.splice(index, 1))
        return next
    }, [entries, activeKey, order])

    useLayoutEffect(() => {
        if (!restoreUpperFocus.current) return
        container.current?.querySelector<HTMLElement>(`[aria-label="${labels.upper}"]`)?.focus()
        restoreUpperFocus.current = false
    }, [activeKey, labels.upper])

    function selectEntry(key: string, restoreFocus = false) {
        if (restoreFocus && key !== activeKey) restoreUpperFocus.current = true
        const index = orderedKeys.indexOf(key)
        if (index > 0) setOrder([key, ...orderedKeys.filter((item) => item !== key)])
        onSelectEntry(key)
    }

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        const target = event.target
        if (!(target instanceof HTMLElement)) return
        const isUpper = target.getAttribute('aria-label') === labels.upper
        const isLower = target.getAttribute('aria-label') === labels.lower
        if (!isUpper && !isLower) return

        if (event.key === 'F6' && !event.ctrlKey && !event.altKey && !event.metaKey) {
            const label = isUpper ? labels.lower : labels.upper
            const other = container.current?.querySelector<HTMLElement>(`[aria-label="${label}"]`)
            if (other) {
                event.preventDefault()
                other.focus()
            }
            return
        }
        if (
            event.altKey &&
            !event.ctrlKey &&
            !event.shiftKey &&
            !event.metaKey &&
            event.code === 'KeyK'
        ) {
            event.preventDefault()
            onToggleLegend()
            return
        }
        if (!event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
        if (curves.length === 0 || orderedKeys.length < 2) return

        const index = entries.findIndex(({key}) => key === activeKey)
        const direction = event.key === 'ArrowUp' ? -1 : 1
        let next: string | undefined
        for (let offset = 1; offset <= entries.length; offset++) {
            const position = (index + direction * offset + entries.length) % entries.length
            const key = entries[position]?.key
            if (curves.some((curve) => curve.key === key)) {
                next = key
                break
            }
        }
        if (!next || next === activeKey) return
        event.preventDefault()
        restoreUpperFocus.current = isUpper
        selectEntry(next)
    }

    const orderedCurves = useMemo(() => {
        const ordered = orderedKeys.flatMap((key) => {
            const curve = curves.find((item) => item.key === key)
            return curve ? [curve] : []
        })
        for (const curve of curves) {
            if (!orderedKeys.includes(curve.key)) ordered.push(curve)
        }
        return ordered
    }, [curves, orderedKeys])

    return {container, handleKeyDown, selectEntry, orderedCurves}
}
