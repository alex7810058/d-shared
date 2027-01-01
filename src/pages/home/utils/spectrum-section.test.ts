import {expect, test} from 'vitest'

import type {SpectrumSectionCurve} from '../model/spectrum-display'
import {getSpectrumSection, getSpectrumSectionAmplitudeBounds} from './spectrum-section'

const first: SpectrumSectionCurve = {
    key: 'first',
    pointNo: 3,
    label: 'Первая кривая',
    color: 'blue',
    step: 2,
    data: [
        [2, 4],
        [4, 8],
        [6, 12],
    ],
}

const second: SpectrumSectionCurve = {
    key: 'second',
    pointNo: 3,
    label: 'Вторая кривая',
    color: 'green',
    step: 3,
    data: [
        [0, 10],
        [3, 20],
        [6, 30],
    ],
}

test('берёт ближайший отсчёт по собственной шкале каждой кривой и сохраняет порядок', () => {
    expect(getSpectrumSection(4.4, [second, first])).toEqual([
        {key: 'second', pointNo: 3, label: 'Вторая кривая', color: 'green', amplitude: 20},
        {key: 'first', pointNo: 3, label: 'Первая кривая', color: 'blue', amplitude: 8},
    ])
    expect(getSpectrumSection(4.6, [second, first]).map(({amplitude}) => amplitude)).toEqual([
        30, 8,
    ])
})

test('подставляет ноль за пределами шкалы и читает последний отсчёт на её границе', () => {
    expect(getSpectrumSection(1, [first])[0]?.amplitude).toBe(0)
    expect(getSpectrumSection(6, [first])[0]?.amplitude).toBe(12)
    expect(getSpectrumSection(6.1, [first])[0]?.amplitude).toBe(0)
})

test('пропускает недоступную амплитуду и не строит сечение без координаты', () => {
    const incomplete: SpectrumSectionCurve = {
        ...first,
        data: [
            [2, 4],
            [4, null],
        ],
    }

    expect(getSpectrumSection(4, [incomplete])[0]?.amplitude).toBeNull()
    expect(getSpectrumSection(undefined, [first])).toEqual([])
})

test('держит шкалу амплитуды по всему набору, включая ноль и отрицательные значения', () => {
    const negative: SpectrumSectionCurve = {
        ...first,
        data: [
            [2, -11],
            [4, null],
        ],
    }

    expect(getSpectrumSectionAmplitudeBounds([first, second])).toEqual({min: 0, max: 30})
    expect(getSpectrumSectionAmplitudeBounds([negative, second])).toEqual({min: -11, max: 30})
    expect(getSpectrumSectionAmplitudeBounds([negative])).toEqual({min: -11, max: 0})
    expect(getSpectrumSectionAmplitudeBounds([])).toBeUndefined()
})
