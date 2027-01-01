import type {SpectrumFrequencyRange as Range, SpectrumSeries} from '../model/spectra'
import {isSpectrumCoordinateInRange} from './utils'

/** Сдвигает диапазон на полширины или ограничивает его границами без сдвига. */
export function panSpectrumRange(
    range: Range,
    bounds: Range,
    direction: -1 | 0 | 1,
): Range | undefined {
    const {start, end} = range
    const span = end - start
    const available = bounds.end - bounds.start
    if (
        ![start, end, bounds.start, bounds.end].every(Number.isFinite) ||
        span <= 0 ||
        available <= 0 ||
        span >= available
    )
        return undefined
    const nextStart = Math.max(
        bounds.start,
        Math.min(bounds.end - span, start + (direction * span) / 2),
    )
    return nextStart === start ? range : {start: nextStart, end: nextStart + span}
}

/** Сдвигает обе границы на заданное число отсчётов активной кривой. */
export function shiftSpectrumZone(
    zone: Range,
    offset: number,
    grid: Pick<SpectrumSeries, 'origin' | 'step'>,
    bounds: Range,
) {
    // Не накапливаем погрешность дробного шага. Границы с другой сетки оставляем между отсчётами.
    function shifted(value: number) {
        const index = Math.round((value - grid.origin) / grid.step)
        const sample = grid.origin + index * grid.step
        return isSpectrumCoordinateInRange(value, sample, sample)
            ? grid.origin + (index + offset) * grid.step
            : value + offset * grid.step
    }
    const start = shifted(zone.start)
    const end = shifted(zone.end)
    // У края не сокращаем ни зону, ни запрошенный шаг.
    if (
        isSpectrumCoordinateInRange(start, bounds.start, bounds.end) &&
        isSpectrumCoordinateInRange(end, bounds.start, bounds.end)
    ) {
        return {start: Math.max(bounds.start, start), end: Math.min(bounds.end, end)}
    }
}
