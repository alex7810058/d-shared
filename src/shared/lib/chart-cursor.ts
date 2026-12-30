/** Находит индекс точки после перемещения курсора в пределах видимого диапазона. */
export function moveChartCursor(
    key: string,
    index: number,
    minimum: number,
    maximum: number,
    step = 1,
): number | undefined {
    if (key === 'Home') return minimum
    if (key === 'End') return maximum
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return

    const direction = key === 'ArrowLeft' ? -1 : 1
    if (index < minimum || index > maximum) return direction > 0 ? minimum : maximum
    return Math.max(minimum, Math.min(maximum, index + direction * step))
}
