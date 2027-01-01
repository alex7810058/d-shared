import type {AcousticRecord} from '@/features/measurement-selection'

import type {SpectrumSeries} from '../model/spectra'
import {convertSpectrumUnits} from './spectrum-units'

type PeakAnalysisRecord = Pick<
    AcousticRecord,
    'source' | 'recordKind' | 'acsType' | 'acsMode' | 'scale' | 'units' | 'upperFreq' | 'devType'
>

export type SpectrumPeak = {
    index: number
    frequencyHz: number
    relativeHeight: number
    description: string
}

export type SpectrumCharacteristicFrequency = {
    frequencyHz: number
    description: string
    window: 'proportional' | 'sideband'
}

export type SpectrumPeakAnalysisOptions = {
    rotationFrequencyHz?: number
    threshold?: number
    characteristicFrequencies?: readonly SpectrumCharacteristicFrequency[]
}

const logReferenceExponents = [undefined, Math.log10(3e-4), -5, -12, -12] as const
const fractionalHarmonics = [0.4, 0.5, 1.5, 2.5]
const harmonicWindow = Math.fround(0.7)
const defaultThreshold = 2

function prepareAmplitudes(series: SpectrumSeries, record: PeakAnalysisRecord) {
    const toAcceleration = (record.acsMode === 1 || record.acsMode === 9) && record.units !== 1
    const logarithmic = record.scale === 1
    const exponent = logReferenceExponents[toAcceleration ? 1 : record.units]
    const fromDecibels = logarithmic && exponent !== undefined
    const order = toAcceleration ? (record.units === 2 ? 1 : record.units === 4 ? 2 : 0) : 0
    if (!order && !fromDecibels) return series.amplitudes

    const explicitlyLinear = convertSpectrumUnits(series, record, 1)
    if (explicitlyLinear) return explicitlyLinear.amplitudes

    const amplitudes = series.amplitudes.slice()
    // Legacy меняет размерность до перевода из децибел. Эти две формулы используют разные множители.
    if (order && !logarithmic) {
        const omega = (2 * Math.PI * series.step) / 1000
        for (let index = 0; index < amplitudes.length; index++) {
            amplitudes[index] = amplitudes[index]! * (omega * index) ** order
        }
    }
    if (fromDecibels) {
        if (toAcceleration) {
            amplitudes[0] = 0
            if (order) {
                const omega = 2 * Math.PI * series.step
                for (let index = 1; index < amplitudes.length; index++) {
                    amplitudes[index] = amplitudes[index]! + order * Math.log10(omega * index)
                }
            }
        }
        for (let index = 0; index < amplitudes.length; index++) {
            const value = amplitudes[index]!
            if (value) amplitudes[index] = 10 ** (value / 20 + exponent)
        }
        if (record.acsMode === 2 && amplitudes[0]! > 0) {
            const normalization = Math.fround(amplitudes[0]! / 100)
            for (let index = 1; index < amplitudes.length; index++) {
                amplitudes[index] = amplitudes[index]! / normalization
            }
            if (record.devType === 8) amplitudes.fill(0, 1, 3) // Спектр-7
            amplitudes[0] = 0
        }
    }
    return amplitudes
}

function getCandidates(amplitudes: Float32Array, size: number, step: number, threshold: number) {
    let total = 0
    for (let index = 1; index < size; index++) total += amplitudes[index]!
    const average = total / (size - 1)
    if (average === 0 || !Number.isFinite(average)) return []

    const candidates: SpectrumPeak[] = []
    for (let index = 1; index < size - 1; index++) {
        const value = amplitudes[index]!
        if (
            value > amplitudes[index - 1]! &&
            value >= amplitudes[index + 1]! &&
            value >= threshold * average
        ) {
            candidates.push({
                index,
                frequencyHz: index * step,
                relativeHeight: Math.fround(value / average),
                description: '',
            })
        }
    }
    return candidates
}

function firstMatch(left: number, right: number, matches: (index: number) => boolean) {
    while (left < right) {
        const center = Math.floor((left + right) / 2)
        if (matches(center)) right = center
        else left = center + 1
    }
    return left
}

function findPeakInWindow(
    peaks: readonly SpectrumPeak[],
    size: number,
    step: number,
    center: number,
    halfWidth: number,
) {
    if (!Number.isFinite(center) || !Number.isFinite(halfWidth) || halfWidth < 0) return undefined
    let left = Math.trunc(Math.fround(center - halfWidth) / step) - 1
    let right = Math.trunc(Math.fround(center + halfWidth) / step) + 1
    if (right - left <= 3) {
        left--
        right++
    }

    const start = firstMatch(0, peaks.length, (index) => peaks[index]!.index >= left)
    const end = firstMatch(
        start,
        peaks.length,
        (index) => peaks[index]!.index >= Math.min(right, size - 1),
    )
    if (start >= end) return undefined

    const middle = firstMatch(start, end, (index) => peaks[index]!.frequencyHz >= center)
    if (middle <= start) return peaks[start]
    if (middle >= end) return peaks[end - 1]

    const low = peaks[middle - 1]!
    const high = peaks[middle]!
    return Math.fround(center - low.frequencyHz) < Math.fround(high.frequencyHz - center)
        ? low
        : high
}

function labelPeaks(
    peaks: SpectrumPeak[],
    size: number,
    step: number,
    rotationFrequencyHz: number,
    characteristicFrequencies: readonly SpectrumCharacteristicFrequency[],
) {
    let unlabelled = peaks.length
    function findHarmonic(multiplier: number, window: number) {
        return findPeakInWindow(
            peaks,
            size,
            step,
            Math.fround(multiplier * rotationFrequencyHz),
            Math.fround(multiplier * step * window),
        )
    }
    function labelHarmonic(peak: SpectrumPeak | undefined, multiplier: number) {
        if (peak && !peak.description) {
            peak.description = `${multiplier}*Fo`
            unlabelled--
        }
    }

    for (let multiplier = 1; multiplier <= 8 && unlabelled; multiplier++) {
        labelHarmonic(findHarmonic(multiplier, 0.7), multiplier)
    }
    for (const multiplier of fractionalHarmonics) {
        if (!unlabelled) break
        labelHarmonic(findHarmonic(multiplier, 0.5), multiplier)
    }
    const limit = Math.trunc((size * step) / rotationFrequencyHz) + 2
    // В Legacy предел числа гармоник имеет тип int. При малом F₀ окно растёт вправо
    // от первого канала, поэтому можно сразу найти гармонику, на которой выбранный пик меняется.
    let multiplier = 9
    while (multiplier < limit && limit <= 0x7fffffff && unlabelled) {
        const peak = findHarmonic(multiplier, harmonicWindow)
        labelHarmonic(peak, multiplier)
        const peakIndex = peak?.index ?? 0
        multiplier =
            rotationFrequencyHz <= step * 0.5
                ? firstMatch(
                      multiplier + 1,
                      limit,
                      (value) => (findHarmonic(value, harmonicWindow)?.index ?? 0) > peakIndex,
                  )
                : multiplier + 1
    }

    for (const {frequencyHz, description, window} of characteristicFrequencies) {
        const center = Math.fround(frequencyHz)
        const halfWidth =
            window === 'sideband'
                ? Math.fround(2 * harmonicWindow * step)
                : (Math.fround(center * harmonicWindow) * step) / rotationFrequencyHz
        const peak = findPeakInWindow(peaks, size, step, center, halfWidth)
        if (peak)
            peak.description = peak.description
                ? `${peak.description}, ${description}`
                : description
    }
}

/** Ищет пики и сопоставляет их с гармониками Legacy по исходным отсчётам спектра. */
export function analyzeSpectrumPeaks(
    series: SpectrumSeries,
    record: PeakAnalysisRecord,
    {
        rotationFrequencyHz,
        threshold = defaultThreshold,
        characteristicFrequencies = [],
    }: SpectrumPeakAnalysisOptions = {},
): SpectrumPeak[] {
    const {axisUnit, origin, step, amplitudes} = series
    if (
        record.recordKind !== 'vector' ||
        record.acsType !== 1 ||
        axisUnit !== 'Hz' ||
        origin !== 0 ||
        !Number.isFinite(step) ||
        step <= 0 ||
        !Number.isFinite(threshold)
    )
        return []
    // Legacy может хранить дополнительный отсчёт на верхней частоте вне диапазона анализа.
    const size = Math.round(record.upperFreq / step)
    if (size < 3 || (size !== amplitudes.length && size !== amplitudes.length - 1)) return []

    const peaks = getCandidates(
        prepareAmplitudes(series, record),
        size,
        step,
        Math.fround(threshold),
    )
    const frequency = Math.fround(rotationFrequencyHz ?? 0)
    if (peaks.length && frequency > 0 && Number.isFinite(frequency)) {
        labelPeaks(peaks, size, step, frequency, characteristicFrequencies)
    }
    for (const peak of peaks) peak.description ||= 'Неизвестный пик'
    return peaks
}
