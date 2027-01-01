import {expect, test} from 'vitest'

import {
    getRecordAverage,
    getSeriesAverage,
    getSignalCycleMs,
    getZoneRms,
} from './spectrum-statistics'

test('СКЗ спектра исключает правую границу и учитывает единицы перемещения', () => {
    const data = Float32Array.of(7, 3, 4, 99)
    expect(getZoneRms(data, 1, 3, 2)).toBeCloseTo(5 * 0.8344, 8)
    expect(getZoneRms(data, 1, 3, 4)).toBeCloseTo(5 * 0.8768, 8)
    expect(getSeriesAverage(data, 1, 3)).toBe(3.5)
    expect(getZoneRms(data, 2, 2, 1)).toBe(0)
    expect(getZoneRms(data, -1, 2, 1)).toBeNaN()
    expect(getZoneRms(Float32Array.of(1, NaN, 2), 0, 2, 1)).toBeNaN()
})

test('среднее исходного спектра исключает дополнительную точку на верхней частоте', () => {
    const series = {
        axisUnit: 'Hz' as const,
        origin: 0,
        step: 2,
        amplitudes: Float32Array.of(1, 2, 9),
    }
    expect(getRecordAverage(series, 4)).toBe(1.5)
    expect(getRecordAverage(series, 6)).toBe(4)
})

test('СКЗ участка сигнала использует среднее всей записи и число отсчётов участка', () => {
    const data = Float32Array.of(2, 4, 6, 8)
    const mean = getSeriesAverage(data)
    expect(getZoneRms(data, 0, 2, 1, mean)).toBeCloseTo(Math.sqrt(5) * 0.8344, 8)
    expect(getZoneRms(data, 1, 1, 1, mean)).toBeNaN()
})

test('первый цикл тахосигнала требует двух спадов, подавляет дребезг и учитывает шаг в мс', () => {
    const amplitudes = new Float32Array(200)
    amplitudes.set([5, 0, 5, 0, 5, 5, 0, 5, 0])
    const series = {axisUnit: 'ms' as const, origin: 0, step: 0.25, amplitudes}
    expect(getSignalCycleMs(series)).toBe(1.25)
    expect(getSignalCycleMs({...series, axisUnit: 'sample'})).toBeUndefined()
    expect(getSignalCycleMs({...series, amplitudes: Float32Array.of(5, 0, 0)})).toBeUndefined()
})
