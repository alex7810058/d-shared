import {type AcousticRecord, getSpectrumRotationFrequencyHz} from '@/features/measurement-selection'

import type {SpectrumSeries} from '../model/spectra'

export type SpectrumUnits = 1 | 2 | 4
type SpectrumUnitRecord = Pick<
    AcousticRecord,
    'source' | 'recordKind' | 'acsType' | 'acsMode' | 'scale' | 'units'
>

const decibelReferenceByUnit = [undefined, 3e-4, 1e-5, 1e-12, 1e-12] as const

function isSavedDirectLinearSpectrum(record: SpectrumUnitRecord) {
    return (
        record.source === 'savedMeasurements' &&
        record.recordKind === 'vector' &&
        record.acsType === 1 &&
        record.acsMode === 1 &&
        record.scale === 0
    )
}

function hasFrequencyAxis(series: SpectrumSeries) {
    return (
        series.axisUnit === 'Hz' &&
        Number.isFinite(series.origin) &&
        Number.isFinite(series.step) &&
        series.step > 0
    )
}

/** Проверяет доступность шкалы дБ по метаданным и частотной оси, если ряд уже загружен. */
export function canDisplaySpectrumDecibels(record: SpectrumUnitRecord, series?: SpectrumSeries) {
    return (
        isSavedDirectLinearSpectrum(record) &&
        decibelReferenceByUnit[record.units] !== undefined &&
        (series === undefined || hasFrequencyAxis(series))
    )
}

/** Пересчитывает линейный обычный спектр в выбранную размерность по формулам Legacy. */
export function convertSpectrumUnits(
    series: SpectrumSeries,
    record: SpectrumUnitRecord,
    target: SpectrumUnits,
): SpectrumSeries | undefined {
    const orders = {1: 0, 2: 1, 4: 2} as const
    if (
        !isSavedDirectLinearSpectrum(record) ||
        !(record.units in orders) ||
        !(target in orders) ||
        !hasFrequencyAxis(series) ||
        series.origin !== 0 ||
        series.amplitudes.length < 2
    )
        return undefined

    if (record.units === target) return series

    const exponent = orders[record.units as SpectrumUnits] - orders[target]
    const amplitudes = new Float32Array(series.amplitudes.length)
    for (let index = 1; index < amplitudes.length; index++) {
        const omega = (2 * Math.PI * series.step * index) / 1000
        amplitudes[index] = series.amplitudes[index]! * omega ** exponent
    }
    return {...series, amplitudes}
}

function convertSpectrumDecibels(
    series: SpectrumSeries,
    originalAmplitudes: Float32Array,
    reference: number,
): SpectrumSeries {
    let minimumPositive = Infinity
    for (const amplitude of series.amplitudes) {
        if (amplitude > 0 && amplitude < minimumPositive) minimumPositive = amplitude
    }
    const zeroLevel = Number.isFinite(minimumPositive)
        ? 20 * Math.log10(minimumPositive / reference)
        : NaN
    const amplitudes = series.amplitudes.map((amplitude, index) => {
        if (amplitude === 0) {
            // Пересчёт размерности может обнулить некорректный отсчёт на нулевой частоте.
            const original = originalAmplitudes[index]!
            return Number.isFinite(original) && original >= 0 ? zeroLevel : NaN
        }
        return Number.isFinite(amplitude) && amplitude > 0
            ? 20 * Math.log10(amplitude / reference)
            : NaN
    })
    return {...series, amplitudes}
}

/** Готовит ряд для просмотра, пересчитывая амплитуду в исходной частотной шкале. */
export function getDisplayedSpectrumSeries(
    series: SpectrumSeries,
    record: AcousticRecord,
    units: SpectrumUnits | undefined,
    relativeFrequency: boolean,
    decibels = false,
) {
    const converted = units === undefined ? undefined : convertSpectrumUnits(series, record, units)
    const linear = converted ?? series
    const effectiveUnit = converted && units !== undefined ? units : record.units
    const reference =
        decibels && canDisplaySpectrumDecibels(record, series)
            ? decibelReferenceByUnit[effectiveUnit]
            : undefined
    const displayed =
        reference === undefined
            ? linear
            : convertSpectrumDecibels(linear, series.amplitudes, reference)
    const frequency = relativeFrequency ? getSpectrumRotationFrequencyHz(record) : undefined
    if (frequency === undefined) return displayed
    return {...displayed, origin: displayed.origin / frequency, step: displayed.step / frequency}
}
