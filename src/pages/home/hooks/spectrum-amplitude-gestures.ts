/** Определяет жест изменения масштаба амплитуды без дополнительных модификаторов. */
export function hasSpectrumAmplitudeZoomModifier(event: MouseEvent) {
    return event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
}

/** Привязывает масштабирование Y к Ctrl со щелчком внутри области построения. */
export function listenForSpectrumAmplitudeZoom(
    element: HTMLDivElement,
    containsPoint: (x: number, y: number) => boolean,
    zoomAmplitude: (zoomIn: boolean) => void,
) {
    function insidePlot(event: MouseEvent) {
        if (!hasSpectrumAmplitudeZoomModifier(event)) return false
        const rect = element.getBoundingClientRect()
        return containsPoint(event.clientX - rect.left, event.clientY - rect.top)
    }

    function zoomByClick(event: MouseEvent) {
        if (event.button !== (event.type === 'click' ? 0 : 2) || !insidePlot(event)) return
        event.preventDefault()
        event.stopImmediatePropagation()
        element.focus()
        zoomAmplitude(event.button === 0)
    }

    function suppressZoomContextMenu(event: MouseEvent) {
        if (event.button !== 2 || !insidePlot(event)) return
        event.preventDefault()
        event.stopImmediatePropagation()
    }

    element.addEventListener('click', zoomByClick, true)
    element.addEventListener('auxclick', zoomByClick, true)
    element.addEventListener('contextmenu', suppressZoomContextMenu, true)
    return () => {
        element.removeEventListener('click', zoomByClick, true)
        element.removeEventListener('auxclick', zoomByClick, true)
        element.removeEventListener('contextmenu', suppressZoomContextMenu, true)
    }
}
