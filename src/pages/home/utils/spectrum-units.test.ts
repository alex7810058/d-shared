import {describe, expect, test} from 'vitest'

import type {AcousticRecord} from '@/features/measurement-selection'

import type {SpectrumSeries} from '../model/spectra'
import {
    canDisplaySpectrumDecibels,
    convertSpectrumUnits,
    getDisplayedSpectrumSeries,
} from './spectrum-units'

const series: SpectrumSeries = {
    axisUnit: 'Hz',
    origin: 0,
    step: 1000 / (2 * Math.PI),
    amplitudes: new Float32Array([11, 2, 8]),
}
const record = {
    source: 'savedMeasurements',
    recordKind: 'vector',
    recordId: 1,
    pointNo: 1,
    sourcePointNo: 1,
    direction: 1,
    devType: 1,
    acsType: 1,
    acsMode: 1,
    scale: 0,
    units: 1,
    upperFreq: 320,
    lowHigh: null,
    sourceComment: '',
    value: null,
} as const satisfies AcousticRecord

describe('пересчёт размерности спектра', () => {
    test.each([
        [1, 2, [0, 2, 4]],
        [1, 4, [0, 2, 2]],
        [2, 1, [0, 2, 16]],
        [2, 4, [0, 2, 4]],
        [4, 1, [0, 2, 32]],
        [4, 2, [0, 2, 16]],
    ] as const)('переводит размерность %i в %i', (from, to, expected) => {
        const result = convertSpectrumUnits(series, {...record, units: from}, to)

        expect(result).toBeDefined()
        expect(Array.from(result!.amplitudes)).toEqual(expected)
        expect(result!.amplitudes).not.toBe(series.amplitudes)
        expect(result).toMatchObject({axisUnit: 'Hz', origin: 0, step: series.step})
        expect(Array.from(series.amplitudes)).toEqual([11, 2, 8])
    })

    test('возвращает исходный ряд при выборе исходной размерности', () => {
        expect(convertSpectrumUnits(series, record, 1)).toBe(series)
    })

    test.each([
        {...record, source: 'archive'},
        {...record, recordKind: 'scalar'},
        {...record, acsType: 2},
        {...record, acsMode: 2},
        {...record, scale: 1},
        {...record, scale: null},
        {...record, units: 3},
    ] as const)('не переводит неподдерживаемые записи %#', (invalid) => {
        expect(convertSpectrumUnits(series, invalid, 2)).toBeUndefined()
    })

    test.each([
        {...series, origin: 2},
        {...series, axisUnit: 'sample' as const},
        {...series, step: 0},
        {...series, step: Number.NaN},
        {...series, amplitudes: new Float32Array([2])},
    ])('не переводит неподдерживаемую сетку %#', (invalid) => {
        expect(convertSpectrumUnits(invalid, record, 2)).toBeUndefined()
    })
})

describe('шкала амплитуды в децибелах', () => {
    test.each([
        [1, [3e-5, 3e-4, 3e-3]],
        [2, [1e-6, 1e-5, 1e-4]],
        [3, [1e-13, 1e-12, 1e-11]],
        [4, [1e-13, 1e-12, 1e-11]],
    ] as const)('применяет опорное значение Legacy для кода единицы %i', (units, samples) => {
        const spectrum = {...series, amplitudes: Float32Array.from(samples)}
        const entry = {...record, units}
        const displayed = getDisplayedSpectrumSeries(spectrum, entry, undefined, false, true)

        expect(canDisplaySpectrumDecibels(entry)).toBe(true)
        expect(displayed.amplitudes[0]).toBeCloseTo(-20, 5)
        expect(displayed.amplitudes[1]).toBeCloseTo(0, 5)
        expect(displayed.amplitudes[2]).toBeCloseTo(20, 5)
        expect(displayed).toMatchObject({axisUnit: 'Hz', origin: 0, step: series.step})
        expect(getDisplayedSpectrumSeries(spectrum, entry, undefined, false)).toBe(spectrum)
        expect(spectrum.amplitudes).toEqual(Float32Array.from(samples))
    })

    test('применяет опору пересчитанной размерности и сохраняет шкалу F₀', () => {
        const spectrum = {...series, amplitudes: new Float32Array([11, 1e-5, 2e-4])}
        const entry = {...record, rotationFrequencyHz: 25}
        const displayed = getDisplayedSpectrumSeries(spectrum, entry, 2, true, true)

        expect(displayed.amplitudes[0]).toBeCloseTo(0, 5)
        expect(displayed.amplitudes[1]).toBeCloseTo(0, 5)
        expect(displayed.amplitudes[2]).toBeCloseTo(20, 5)
        expect(displayed.step).toBe(series.step / 25)
    })

    test('применяет исходную опору, если сетка спектра не допускает пересчёт размерности', () => {
        const spectrum = {...series, origin: 10, amplitudes: new Float32Array([3e-3, 3e-4])}
        const displayed = getDisplayedSpectrumSeries(spectrum, record, 2, false, true)

        expect(displayed.amplitudes[0]).toBeCloseTo(20, 5)
        expect(displayed.amplitudes[1]).toBeCloseTo(0, 5)
        expect(displayed.origin).toBe(10)
    })

    test('заменяет нули минимальной положительной амплитудой и оставляет разрывы', () => {
        const spectrum = {
            ...series,
            amplitudes: new Float32Array([0, 3e-3, -1, Infinity, NaN, 3e-5, -0, -Infinity]),
        }
        const displayed = getDisplayedSpectrumSeries(spectrum, record, undefined, false, true)

        expect(displayed.amplitudes[0]).toBeCloseTo(-20, 5)
        expect(displayed.amplitudes[6]).toBeCloseTo(-20, 5)
        expect(displayed.amplitudes[2]).toBeNaN()
        expect(displayed.amplitudes[3]).toBeNaN()
        expect(displayed.amplitudes[4]).toBeNaN()
        expect(displayed.amplitudes[7]).toBeNaN()
    })

    test('сохраняет разрыв на нулевой частоте после пересчёта размерности', () => {
        const spectrum = {...series, amplitudes: new Float32Array([NaN, 1e-5, 2e-4])}
        const displayed = getDisplayedSpectrumSeries(spectrum, record, 2, false, true)

        expect(displayed.amplitudes[0]).toBeNaN()
    })

    test.each([
        [0, 0, -0],
        [0, -1, Infinity, -Infinity, NaN],
    ])('показывает разрывы для ряда без положительных амплитуд %#', (...samples) => {
        const spectrum = {...series, amplitudes: new Float32Array(samples)}
        const displayed = getDisplayedSpectrumSeries(spectrum, record, undefined, false, true)

        expect(Array.from(displayed.amplitudes)).toEqual(samples.map(() => NaN))
    })

    test.each([
        {...record, source: 'archive'},
        {...record, recordKind: 'scalar'},
        {...record, acsType: 2},
        {...record, acsMode: 2},
        {...record, scale: 1},
        {...record, scale: null},
        {...record, units: 5},
        {...record, units: 1.5},
    ] as const)('оставляет исходную шкалу для неподдерживаемой записи %#', (entry) => {
        expect(getDisplayedSpectrumSeries(series, entry, undefined, false, true)).toBe(series)
        expect(canDisplaySpectrumDecibels(entry)).toBe(false)
    })

    test.each([
        {...series, origin: Infinity},
        {...series, axisUnit: 'sample' as const},
        {...series, step: 0},
        {...series, step: NaN},
    ])('оставляет исходную шкалу для неподтверждённой частотной оси %#', (spectrum) => {
        expect(getDisplayedSpectrumSeries(spectrum, record, undefined, false, true)).toBe(spectrum)
        expect(canDisplaySpectrumDecibels(record, spectrum)).toBe(false)
    })
})
