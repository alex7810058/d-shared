import type {
    SpectrumAmplitudeBounds,
    SpectrumSectionCurve,
    SpectrumSectionPoint,
} from '../model/spectrum-display'
import {isSpectrumCoordinateInRange} from './utils'

function getAmplitude(data: SpectrumSectionCurve['data'], step: number, frequency: number) {
    const origin = data[0]?.[0]
    const end = data.at(-1)?.[0]
    if (origin === undefined || end === undefined) return null
    if (!isSpectrumCoordinateInRange(frequency, origin, end)) return 0
    return data[Math.round((frequency - origin) / step)]?.[1] ?? null
}

/** Возвращает отсчёт каждой кривой в порядке нижнего графика. */
export function getSpectrumSection(
    frequency: number | undefined,
    curves: readonly SpectrumSectionCurve[],
): SpectrumSectionPoint[] {
    if (frequency === undefined || !Number.isFinite(frequency)) return []
    return curves.map(({key, pointNo, label, color, step, data}) => ({
        key,
        pointNo,
        label,
        color,
        amplitude: getAmplitude(data, step, frequency),
    }))
}

/** Определяет общую шкалу сечения независимо от текущей координаты маркера. */
export function getSpectrumSectionAmplitudeBounds(
    curves: readonly SpectrumSectionCurve[],
): SpectrumAmplitudeBounds | undefined {
    let min = 0
    let max = 0
    for (const {data} of curves) {
        for (const [, amplitude] of data) {
            if (amplitude === null) continue
            min = Math.min(min, amplitude)
            max = Math.max(max, amplitude)
        }
    }
    return min < max ? {min, max} : undefined
}
