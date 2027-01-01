type Point = [number, number | null]

/** Возвращает границы амплитуд по исходным отсчётам, включая точки, пропущенные при отрисовке. */
export function getSpectrumAmplitudeBounds(points: Point[]) {
    let min = Infinity
    let max = -Infinity
    for (const [, amplitude] of points) {
        if (amplitude === null) continue
        min = Math.min(min, amplitude)
        max = Math.max(max, amplitude)
    }
    return {min, max}
}

/** Возвращает номера отсчётов внутри видимого диапазона с учётом точности вычислений. */
export function getVisiblePointRange({start, end}: {start: number; end: number}) {
    const tolerance = Number.EPSILON * Math.max(1, end)
    return {minimum: Math.ceil(start - tolerance), maximum: Math.floor(end + tolerance)}
}

/** Вычисляет число отсчётов на пиксель видимой области для отрисовки и шага маркера. */
export function getSpectrumPointStep(pointCount: number, plotWidth: number) {
    return Math.max(1, Math.floor(pointCount / Math.max(1, plotWidth)))
}

/** Оставляет для отрисовки максимум модуля в каждой группе и сохраняет разрывы линии. */
export function sampleSpectrumPoints(points: Point[], step: number) {
    if (step <= 1) return points

    const sampled: Point[] = []
    function pushGap(point: Point | undefined) {
        if (point && sampled.at(-1)?.[1] !== null) sampled.push(point)
    }

    for (let start = 0; start < points.length; start += step) {
        let peak: Point | undefined
        let magnitude = -1
        let gapBeforePeak: Point | undefined
        let gapAfterPeak: Point | undefined

        const end = Math.min(points.length, start + step)
        for (let index = start; index < end; index++) {
            const point = points[index]!
            const value = point[1]
            if (value === null) {
                gapAfterPeak ??= point
                continue
            }
            const absolute = Math.abs(value)
            if (absolute <= magnitude) continue
            peak = point
            magnitude = absolute
            gapBeforePeak ??= gapAfterPeak
            gapAfterPeak = undefined
        }
        pushGap(gapBeforePeak)
        if (peak) sampled.push(peak)
        pushGap(gapAfterPeak)
    }
    return sampled
}
