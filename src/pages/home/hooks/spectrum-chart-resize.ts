/** Объединяет изменения размеров при раскрытии легенды и движении разделителя. */
export function observeSpectrumChartSize(element: HTMLElement, resize: () => void) {
    let timer: ReturnType<typeof setTimeout> | undefined
    const observer = new ResizeObserver(() => {
        clearTimeout(timer)
        timer = setTimeout(resize, 60)
    })
    observer.observe(element)
    return () => {
        observer.disconnect()
        clearTimeout(timer)
    }
}
