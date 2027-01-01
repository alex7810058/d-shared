import {describe, expect, test} from 'vitest'

import type {SpectrumSeries} from '../model/spectra'
import {analyzeSpectrumPeaks} from './spectrum-peak-analysis'

const record = {
    source: 'savedMeasurements',
    recordKind: 'vector',
    acsType: 1,
    acsMode: 1,
    scale: 0,
    units: 1,
    devType: 1,
} as const

function spectrum(amplitudes: number[], step = 10): SpectrumSeries {
    return {axisUnit: 'Hz', origin: 0, step, amplitudes: Float32Array.from(amplitudes)}
}

function spectrumWithPeaks(size: number, indices: number[]): SpectrumSeries {
    const values = Array<number>(size).fill(0)
    for (const index of indices) values[index] = 10
    return spectrum(values)
}

describe('анализ пиков спектра', () => {
    test('берёт левую точку плато, включает равенство порогу и исключает постоянную составляющую из среднего', () => {
        const series = spectrum([1000, 1, 6, 6, 1, 1])

        expect(analyzeSpectrumPeaks(series, {...record, upperFreq: 60})).toEqual([
            {index: 2, frequencyHz: 20, relativeHeight: 2, description: 'Неизвестный пик'},
        ])
        expect(analyzeSpectrumPeaks(series, {...record, upperFreq: 60}, {threshold: 2.1})).toEqual(
            [],
        )
    })

    test('исключает верхний отсчёт при наличии отсчёта на правой границе спектра', () => {
        const series = spectrum([0, 0, 9, 0, 20, 900])
        const peaks = analyzeSpectrumPeaks(
            series,
            {...record, source: 'archive', upperFreq: 50},
            {
                threshold: 1,
            },
        )

        expect(peaks.map((peak) => peak.index)).toEqual([2])
        expect(peaks[0]?.relativeHeight).toBeCloseTo(9 / (29 / 4))
    })

    test('применяет преобразование скорости в ускорение к обычному и полному спектру, сохраняя исходный ряд', () => {
        const series = spectrum([1000, 7, 1, 5, 0], 1000 / (2 * Math.PI))
        const metadata = {...record, units: 2, upperFreq: 5 * series.step}

        expect(analyzeSpectrumPeaks(series, metadata).map((peak) => peak.index)).toEqual([3])
        expect(
            analyzeSpectrumPeaks(series, {...metadata, source: 'archive', acsMode: 9}).map(
                (peak) => peak.index,
            ),
        ).toEqual([3])
        expect(Array.from(series.amplitudes)).toEqual([1000, 7, 1, 5, 0])
    })

    test('сохраняет размерность линейного спектра огибающей', () => {
        const series = spectrum([0, 7, 1, 5, 0], 1000 / (2 * Math.PI))
        const metadata = {...record, acsMode: 2, units: 2, upperFreq: 5 * series.step}

        expect(analyzeSpectrumPeaks(series, metadata).map((peak) => peak.index)).toEqual([1])
    })

    test('переводит сохранённую шкалу дБ в линейную перед расчётом высоты', () => {
        const series = spectrum([400, 0, 20, 0, 0, 0])
        const peaks = analyzeSpectrumPeaks(series, {...record, scale: 1, upperFreq: 60})

        expect(peaks.map(({index, relativeHeight}) => [index, relativeHeight])).toEqual([[2, 5]])
    })

    test('нормализует логарифмическую огибающую Спектр-7', () => {
        const series = spectrum([20, 40, 30, 20, 25, 0])
        const peaks = analyzeSpectrumPeaks(series, {
            ...record,
            acsMode: 2,
            devType: 8,
            scale: 1,
            upperFreq: 60,
        })

        expect(peaks.map((peak) => peak.index)).toEqual([4])
    })

    test('включает дробные и высшие гармоники, оставляя строки в порядке частот', () => {
        const series = spectrumWithPeaks(182, [8, 10, 20, 30, 40, 50, 180])
        const descriptions = analyzeSpectrumPeaks(
            series,
            {...record, upperFreq: 1820},
            {
                rotationFrequencyHz: 200,
            },
        ).map((peak) => peak.description)

        expect(descriptions).toEqual([
            '0.4*Fo',
            '0.5*Fo',
            '1*Fo',
            '1.5*Fo',
            '2*Fo',
            '2.5*Fo',
            '9*Fo',
        ])
    })

    test('при равном отклонении от F₀ предпочитает правый пик даже при меньшей амплитуде', () => {
        const series = spectrum([0, 0, 18, 0, 10, 0, 0, 0, 0, 0, 0, 0])
        const peaks = analyzeSpectrumPeaks(
            series,
            {...record, upperFreq: 120},
            {
                rotationFrequencyHz: 30,
            },
        )

        expect(peaks.find((peak) => peak.description === '1*Fo')?.index).toBe(4)
    })

    test('сохраняет первое совпадение оборотной гармоники, дописывая частоты оборудования в порядке входа', () => {
        const peaks = analyzeSpectrumPeaks(
            spectrumWithPeaks(20, [2]),
            {...record, upperFreq: 200},
            {
                rotationFrequencyHz: 10,
                characteristicFrequencies: [
                    {frequencyHz: 20, description: 'Fнаруж', window: 'proportional'},
                    {frequencyHz: 22, description: '(Fсеп + Fo)', window: 'sideband'},
                ],
            },
        )

        expect(peaks[0]?.description).toBe('1*Fo, Fнаруж, (Fсеп + Fo)')
    })

    test('отбрасывает нулевой или неподтверждённый спектр и пропускает подписи при отсутствии F₀', () => {
        const peaks = spectrumWithPeaks(10, [2])

        expect(analyzeSpectrumPeaks(spectrum([0, 0, 0]), {...record, upperFreq: 30})).toEqual([])
        expect(
            analyzeSpectrumPeaks({...peaks, axisUnit: 'sample'}, {...record, upperFreq: 100}),
        ).toEqual([])
        expect(
            analyzeSpectrumPeaks(
                peaks,
                {...record, upperFreq: 100},
                {
                    rotationFrequencyHz: Number.MIN_VALUE,
                },
            )[0]?.description,
        ).toBe('Неизвестный пик')
    })

    test.each([0, -1])('принимает порог %f', (threshold) => {
        const peaks = analyzeSpectrumPeaks(
            spectrum([0, 1, 0, 9, 0]),
            {...record, upperFreq: 50},
            {threshold},
        )

        expect(peaks.map((peak) => peak.index)).toEqual([1, 3])
    })

    test('находит метку высшей гармоники при оборотной частоте гораздо меньше шага оси', () => {
        const series = {...spectrumWithPeaks(150, [100, 110]), step: 1}
        const frequencyHz = 0.0000001
        const peaks = analyzeSpectrumPeaks(
            series,
            {...record, upperFreq: 150},
            {
                rotationFrequencyHz: frequencyHz,
            },
        )

        expect(peaks[0]?.description).toBe('143*Fo')
        const secondHarmonic = Number(peaks[1]?.description.split('*')[0])
        expect(secondHarmonic * frequencyHz).toBeCloseTo(105, 4)
    })
})
