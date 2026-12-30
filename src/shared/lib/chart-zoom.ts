/** Возвращает следующий двукратный шаг масштабирования в диапазоне от 1/64 до 64. */
export function stepChartZoom(factor: number, zoomIn: boolean): number {
    return zoomIn ? Math.min(factor * 2, 64) : Math.max(factor / 2, 1 / 64)
}
