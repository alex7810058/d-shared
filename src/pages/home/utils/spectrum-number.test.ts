import {expect, test} from 'vitest'

import {formatSpectrumNumber} from './spectrum-number'

test.each([
    [0, '0,00'],
    [-0, '0,00'],
    [1, '1,00'],
    [-1.235, '-1,24'],
    [0.01, '0,01'],
    [0.009999, '0,01'],
    [0.001234, '0,00123'],
    [-0.00001, '-0,00001'],
    [0.000004, '4e-6'],
    [-0.000004, '-4e-6'],
    [1e-300, '1e-300'],
    [9999999.99, '9999999,99'],
    [10000000, '1e7'],
    [-10000000, '-1e7'],
    [1e300, '1e300'],
    [Number.NaN, '—'],
    [Infinity, '—'],
])('форматирует %s как %s', (value, expected) => {
    expect(formatSpectrumNumber(value)).toBe(expected)
})

test('числовая часть ограничена десятью символами для крайних значений', () => {
    for (const value of [
        -Number.MAX_VALUE,
        Number.MAX_VALUE,
        -Number.MIN_VALUE,
        Number.MIN_VALUE,
        -123456789.345,
        123456789.345,
    ]) {
        expect(formatSpectrumNumber(value).length).toBeLessThanOrEqual(10)
        expect(Number(formatSpectrumNumber(value).replace(',', '.'))).not.toBe(0)
    }
})
