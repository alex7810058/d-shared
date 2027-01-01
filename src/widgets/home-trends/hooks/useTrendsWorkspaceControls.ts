import {useEffect, useId, useRef, useState} from 'react'

/** Управляет фокусом графика и сворачиванием списка параметров. */
export function useTrendsWorkspaceControls(valid: boolean, data: readonly unknown[] | undefined) {
    const rootRef = useRef<HTMLDivElement>(null)
    const outsideClose = useRef(false)
    const [parametersOpen, setParametersOpen] = useState(true)
    const parametersId = useId()

    function onPointerDownOutside(event: Event) {
        outsideClose.current =
            event.target instanceof Node && !rootRef.current?.contains(event.target)
    }

    function focusGraph() {
        const graph = rootRef.current?.querySelector<HTMLButtonElement>(
            'button[aria-label="График трендов по времени"]',
        )
        graph?.focus({preventScroll: true})
        return Boolean(graph)
    }
    function onCloseAutoFocus(event: Event) {
        if (!outsideClose.current && focusGraph()) event.preventDefault()
        outsideClose.current = false
    }
    useEffect(() => {
        const root = rootRef.current
        if (!root) return
        function onClick(event: MouseEvent) {
            if (
                event.detail === 0 ||
                !(event.target instanceof Element) ||
                event.target.closest(
                    'input, textarea, select, [contenteditable="true"], [aria-haspopup], [aria-label="Горячие клавиши графика"]',
                )
            )
                return
            if (!focusGraph())
                requestAnimationFrame(() => {
                    if (
                        document.activeElement === document.body ||
                        rootRef.current?.contains(document.activeElement)
                    )
                        focusGraph()
                })
        }
        root.addEventListener('click', onClick)
        return () => root.removeEventListener('click', onClick)
    }, [])
    useEffect(() => {
        if (!valid || !data?.length) return
        function onKeyDown(event: KeyboardEvent) {
            if (
                event.key.toLowerCase() !== 'h' ||
                event.ctrlKey ||
                event.altKey ||
                event.metaKey ||
                event.shiftKey ||
                event.repeat ||
                event.defaultPrevented
            )
                return
            if (
                event.target instanceof Element &&
                event.target.closest(
                    'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]',
                )
            )
                return
            if (
                document.querySelector(
                    '[role="dialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]',
                )
            )
                return
            event.preventDefault()
            setParametersOpen((open) => !open)
            if (
                !(event.target instanceof Element) ||
                event.target === document.body ||
                rootRef.current?.contains(event.target)
            )
                focusGraph()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [valid, data])

    return {
        rootRef,
        parametersId,
        parametersOpen,
        setParametersOpen,
        onCloseAutoFocus,
        onPointerDownOutside,
    }
}
