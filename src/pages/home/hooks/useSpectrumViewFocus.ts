import {useLayoutEffect, useRef, useState, type FocusEvent} from 'react'

type Graph = 'primary' | 'overview'

/** Возвращает управление последнему графику после команды просмотра. */
export function useSpectrumViewFocus() {
    const viewRef = useRef<HTMLDivElement>(null)
    const lastGraph = useRef<Graph>('primary')
    const [restoreRequest, setRestoreRequest] = useState(0)

    function rememberGraph(event: FocusEvent<HTMLDivElement>) {
        if (!(event.target instanceof HTMLElement)) return
        const graph = event.target.dataset.spectrumFocus
        if (graph === 'primary' || graph === 'overview') lastGraph.current = graph
    }

    function restoreChartFocus() {
        const view = viewRef.current
        if (!view || view.hidden || !view.querySelector('[data-spectrum-focus]')) return false
        setRestoreRequest((request) => request + 1)
        return true
    }

    useLayoutEffect(() => {
        if (restoreRequest === 0) return
        const view = viewRef.current
        if (!view || view.hidden) return
        const graph =
            view.querySelector<HTMLElement>(`[data-spectrum-focus="${lastGraph.current}"]`) ??
            view.querySelector<HTMLElement>('[data-spectrum-focus]')
        graph?.focus()
    }, [restoreRequest])

    return {viewRef, rememberGraph, restoreChartFocus}
}
