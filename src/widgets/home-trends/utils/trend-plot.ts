import {timeDelta} from './trend-time'
import type {TrendSeries, TrendPoint} from './trends'

/** Переводит архивные точки в координаты графика с отдельным масштабом каждого ряда. */
export function trendPlot(series: TrendSeries[], {width, height}: {width: number; height: number}) {
    const plot = {left: 72, right: width - 16, top: 16, bottom: height - 32}
    const runsByTime = new Map<number, Map<number, number>>()
    const ranges = new Map<string, {min: number; max: number}>()
    for (const {points, key, colorKey} of series) {
        const range = ranges.get(colorKey ?? key) ?? {min: Infinity, max: -Infinity}
        for (const {time, micros, runId, value} of points) {
            const runs = runsByTime.get(time) ?? new Map<number, number>()
            if (runId !== null) runs.set(runId, micros ?? 0)
            runsByTime.set(time, runs)
            range.min = Math.min(range.min, value)
            range.max = Math.max(range.max, value)
        }
        ranges.set(colorKey ?? key, range)
    }
    const times = [...runsByTime.keys()].sort((a, b) => a - b)
    const first = times[0] ?? 0
    const last = times.at(-1) ?? first
    const x = (time: number) =>
        first === last
            ? (plot.left + plot.right) / 2
            : plot.left + 14 + ((time - first) / (last - first)) * (plot.right - plot.left - 28)
    const xByRun = new Map<number, number>()
    for (const [index, time] of times.entries()) {
        const ids = runsByTime.get(time)!
        const runs = [...ids.keys()].sort((a, b) => ids.get(a)! - ids.get(b)! || a - b)
        const center = x(time)
        const previous = times[index - 1]
        const next = times[index + 1]
        const before = previous === undefined ? Infinity : center - x(previous)
        const after = next === undefined ? Infinity : x(next) - center
        const width = Math.min(24, before * 0.75, after * 0.75)
        for (const [position, id] of runs.entries()) {
            const offset = runs.length === 1 ? 0 : (position / (runs.length - 1) - 0.5) * width
            xByRun.set(id, center + offset)
        }
    }
    const middle = first + (last - first) / 2
    const plotWidth = plot.right - plot.left
    // Подписи крайних дат направлены внутрь графика, поэтому им нужен запас по ширине.
    const timeTicks = [middle]
    if (first !== last && plotWidth >= 248) {
        if (plotWidth < 360) timeTicks.pop()
        timeTicks.unshift(first)
        timeTicks.push(last)
    }
    return {
        plot,
        timeTicks: timeTicks.map((time) => ({time, x: x(time)})),
        rows: series.map((row) => {
            const {min, max} = ranges.get(row.colorKey ?? row.key)!
            const padding = min === max ? Math.abs(max) * 0.05 || 1 : 0
            const low = min - padding
            const high = max + padding
            const y = (value: number) =>
                plot.bottom - ((value - low) / (high - low)) * (plot.bottom - plot.top)
            const points = row.points.map((point) => ({
                ...point,
                x:
                    point.runId === null
                        ? x(point.time)
                        : (xByRun.get(point.runId) ?? x(point.time)),
                y: y(point.value),
            }))
            const path = points
                .map(
                    ({x, y, index}, i) =>
                        `${points[i - 1]?.index === index - 1 ? 'L' : 'M'}${x},${y}`,
                )
                .join(' ')
            const ticks = [low, low + (high - low) / 2, high].map((value) => ({value, y: y(value)}))
            return {...row, points, path, ticks}
        }),
    }
}

type Pixel = {x: number; y: number}

/** Возвращает индекс видимой точки, ближайшей по X, а при равных X — по Y. */
export function nearestTrendPoint<T>(
    points: readonly T[],
    target: Pixel,
    visiblePixel: (point: T) => Pixel | undefined,
): number | undefined {
    let closest: {index: number; dx: number; dy: number} | undefined
    points.forEach((point, index) => {
        const pixel = visiblePixel(point)
        if (!pixel) return
        const dx = Math.abs(target.x - pixel.x)
        const dy = Math.abs(target.y - pixel.y)
        if (!closest || dx < closest.dx || (dx === closest.dx && dy < closest.dy)) {
            closest = {index, dx, dy}
        }
    })
    return closest?.index
}

/** При смене линии сохраняет диагноз или находит ближайшую по времени видимую точку. Возвращает −1 для пустого участка. */
export function nearestVisibleSample<T extends TrendPoint>(
    points: T[],
    origin: TrendPoint,
    inRange: (point: T) => boolean,
) {
    let nearest = -1
    let distance = Infinity
    for (const [index, point] of points.entries()) {
        if (!inRange(point)) continue
        if (origin.runId !== null && point.runId === origin.runId) {
            nearest = index
            break
        }
        const delta = Math.abs(timeDelta(point, origin))
        if (delta < distance) {
            nearest = index
            distance = delta
        }
    }

    return nearest
}
