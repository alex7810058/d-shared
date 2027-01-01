import type {AcousticRecord} from '@/features/measurement-selection'

import type {SpectrumSeries} from '../model/spectra'

/** Число линий без дополнительного отсчёта на верхней частоте Legacy. */
export function getSpectrumSize(series: SpectrumSeries, upperFrequency: number) {
    const {amplitudes, origin, step} = series
    const size = Math.round(upperFrequency / step)
    return series.axisUnit === 'Hz' && origin === 0 && size > 0 && size === amplitudes.length - 1
        ? size
        : amplitudes.length
}

/** Среднее всей исходной записи по CAcoustic::average. */
export function getRecordAverage(series: SpectrumSeries, upperFrequency: number) {
    const {amplitudes} = series
    const count = getSpectrumSize(series, upperFrequency)
    let sum = 0
    for (let i = 0; i < count; i++) sum += amplitudes[i]!
    return sum / count
}

/** Как в Series.cpp, среднее участка и смещение сигнала накапливаются в float. */
export function getSeriesAverage(data: Float32Array, start = 0, end = data.length) {
    if (start < 0 || end > data.length || start > end) return NaN
    if (start === end) return data[start] ?? NaN
    let sum = 0
    for (let i = start; i < end; i++) sum = Math.fround(sum + data[i]!)
    return Math.fround(sum / (end - start))
}

/** СКЗ по CSeries::getRms. Правая граница исключается, сигнал центрируется по всей записи. */
export function getZoneRms(
    data: Float32Array,
    start: number,
    end: number,
    units: number,
    signalMean?: number,
) {
    if (start < 0 || end >= data.length || start > end) return NaN
    const coefficient = units === 4 ? 0.8768 : 0.8344
    let sum = 0
    if (signalMean === undefined) {
        for (let i = start; i < end; i++) sum += Math.fround(data[i]! * data[i]!)
    } else {
        for (let i = start; i < end; i++) {
            const delta = Math.fround(data[i]! - signalMean)
            sum += Math.fround(delta * delta)
        }
        sum /= end - start
    }
    return Math.sqrt(sum) * coefficient
}

/** Признак сигнала фазоотметчика из CAcoustic::isTaxSignal. */
export function isTachometer(record: AcousticRecord) {
    return (
        record.acsType === 2 &&
        record.recordKind === 'vector' &&
        (record.pointNo < 0 || (record.direction & 0x1f) === 16)
    )
}

/** Из выбранных фазоотметчиков Legacy берёт запись с наибольшей верхней частотой. */
export function selectTachometer<T extends AcousticRecord>(entries: T[]) {
    return entries.reduce<T | undefined>(
        (best, entry) =>
            isTachometer(entry) && (!best || entry.upperFreq > best.upperFreq) ? entry : best,
        undefined,
    )
}

/** Длина первого цикла между спадами тахосигнала по Shared/SigBounds.cpp. */
export function getSignalCycleMs(series?: SpectrumSeries) {
    if (!series || series.axisUnit !== 'ms') return
    const {amplitudes: data, step} = series
    let min = Infinity
    let max = -Infinity
    for (const value of data) {
        min = Math.min(min, value)
        max = Math.max(max, value)
    }
    const threshold = 0.3 * min + 0.7 * max
    const minCycle = Math.floor(data.length / 50)
    let first: number | undefined
    for (let i = 1; i < data.length; i++) {
        if (data[i - 1]! >= threshold && data[i]! < threshold) {
            if (first === undefined) first = i
            else if (i - first >= minCycle) return (i - first) * step
        }
    }
}
