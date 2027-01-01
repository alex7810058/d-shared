import {expect, test} from 'vitest'

import {
    calculationComment,
    calculationFunctionRouteName,
    changeCalculationMode,
    validCalculationFields,
} from './calculation-function'

const base = {
    inputKind: 'Spectrum',
    deviceType: 'AudioCard',
    direction: 'Vert',
    fulcrumNo: 2,
    mode: 'Ordinary',
    size: 1600,
    avgCount: 4,
    units: 'Accel',
    filterFreq: 0,
    upperFreq: 1000,
    comment: 'Опора Сп;частота вращения|',
}

test('переходы между типами сохраняют опору и направление функции', () => {
    const signal = changeCalculationMode(base, 'Signal', 'Ordinary')
    expect(signal).toMatchObject({
        fulcrumNo: 2,
        direction: 'Vert',
        size: 8192,
        avgCount: 1,
        comment: base.comment,
    })
    expect(changeCalculationMode(signal, 'Spectrum', 'Rounded')).toMatchObject({
        size: 800,
        filterFreq: 8000,
        upperFreq: 500,
    })
    const scalar = changeCalculationMode(signal, 'Scalar', 'Phase')
    expect(scalar).toMatchObject({
        harmonicNo: 1,
        units: 'PhaseDegree',
        upperFreq: 10,
        filterFreq: 50,
    })
    expect(validCalculationFields({...scalar, upperFreq: 51})).toBe(false)
    const harmonic = changeCalculationMode(scalar, 'Scalar', 'Harmonic')
    expect(harmonic).toMatchObject({
        warnLimit: 10,
        alarmLimit: 50,
        upperFreq: 0,
        filterFreq: 0,
        size: 1,
    })
    expect(harmonic.harmonicNo).toBeUndefined()
})
test('извлекает комментарий из строки с уставками', () => {
    expect(
        calculationComment('Насос СкVibr;проверить на холостом ходу|[10.000000/50.000000]'),
    ).toBe('проверить на холостом ходу')
})

test('принимает точное число усреднений спектра в диапазоне DiesSP', () => {
    for (const avgCount of [1, 3, 32767])
        expect(validCalculationFields({...base, avgCount})).toBe(true)
    for (const avgCount of [0, 1.5, 32768])
        expect(validCalculationFields({...base, avgCount})).toBe(false)
})

test('СТД-510 допускает точное число усреднений сигнала, а фильтр огибающей задаётся целыми герцами', () => {
    const signal = changeCalculationMode(base, 'Signal', 'Ordinary')
    for (const avgCount of [1, 3, 32767])
        expect(validCalculationFields({...signal, avgCount}, 'STD510')).toBe(true)
    for (const avgCount of [0, 1.5, 32768])
        expect(validCalculationFields({...signal, avgCount}, 'STD510')).toBe(false)
    const envelope = changeCalculationMode(base, 'Spectrum', 'Rounded')
    expect(validCalculationFields({...envelope, filterFreq: 8000.5}, 'STD510')).toBe(false)
    expect(validCalculationFields({...envelope, filterFreq: 8000.5}, 'STD500')).toBe(true)
    const phase = changeCalculationMode(signal, 'Scalar', 'Phase')
    expect(validCalculationFields({...phase, filterFreq: 50.5}, 'STD510')).toBe(true)
})

test('дробная нижняя граница допускается только для фазы СТД-510', () => {
    const phase = changeCalculationMode(base, 'Scalar', 'Phase')
    expect(validCalculationFields({...phase, upperFreq: 10.5}, 'STD510')).toBe(true)
    expect(validCalculationFields({...phase, upperFreq: 10.5}, 'STD500')).toBe(false)
    expect(validCalculationFields({...base, upperFreq: 1000.5}, 'STD510')).toBe(false)
    for (const upperFreq of [-0.5, 50.5, Number.POSITIVE_INFINITY])
        expect(validCalculationFields({...phase, upperFreq}, 'STD510')).toBe(false)
})

test('СТД-3300 проверяет границы ручного ввода по формату DiesSP', () => {
    const signal = {...base, inputKind: 'Signal', upperFreq: 5000, size: 32768}
    expect(validCalculationFields({...signal, avgCount: 32767}, 'STD3300')).toBe(true)
    expect(validCalculationFields({...signal, avgCount: 32768}, 'STD3300')).toBe(false)
    expect(validCalculationFields({...signal, size: 2147483648}, 'STD3300')).toBe(false)
    expect(validCalculationFields({...signal, upperFreq: 2147483648}, 'STD3300')).toBe(false)
    const envelope = {...base, mode: 'Rounded', filterFreq: 8000.5}
    expect(validCalculationFields(envelope, 'STD3300')).toBe(false)
    const phase = changeCalculationMode(base, 'Scalar', 'Phase')
    expect(validCalculationFields({...phase, upperFreq: 10.5, filterFreq: 50.5}, 'STD3300')).toBe(
        true,
    )
})

test.each([
    ['Peak', 'СкPeak_мм'],
    ['Range', 'СкRange_мм'],
])('имя функции Falcon в режиме %s использует сокращение единицы кода 3', (mode, name) => {
    expect(
        calculationFunctionRouteName(
            {inputKind: 'Scalar', mode, units: 'mm', direction: 'Vert', fulcrumNo: 1},
            'FALCON',
        ),
    ).toBe(name)
})
