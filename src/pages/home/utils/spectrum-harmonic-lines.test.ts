import {expect, test} from 'vitest'

import {buildHarmonicLines} from './spectrum-harmonic-lines'

test('пересчитывает частоту маркера из относительной шкалы F₀ в герцы', () => {
    const lines = buildHarmonicLines('marker', 2, 25, true)
    expect(lines[2]?.frequencyHz).toBe(50)
})

test('гармоники F₀ требуют положительной оборотной частоты', () => {
    expect(buildHarmonicLines('rotation', 2, undefined, false)).toEqual([])
    expect(buildHarmonicLines('rotation', 2, 25, false)[2]?.frequencyHz).toBe(25)
})

test('строит для подшипника кратности, ограничивая сепаратор одной линией', () => {
    const config = {
        fulcrums: [{fulcrumId: 'f', number: 3}],
        bearings: [
            {
                id: 'b',
                fulcrum: 'f',
                kind: 'rolling',
                catalogItemId: 7,
                d_in_mm: 180,
                d_out_mm: 380,
                d_roller_mm: 50,
                rollers_cnt: 15,
                contact_angle_deg: 14,
            },
        ],
        catalog: [{id: 7, path: 'Россия/3636'}],
    }
    const lines = buildHarmonicLines('bearing', 0, 25, false, config, 3)
    expect(lines).toHaveLength(10)
    expect(lines.filter(({label}) => label?.startsWith('сеп'))).toHaveLength(1)
    expect(lines.filter(({label}) => label?.includes('н.о'))).toHaveLength(3)
    expect(lines.every(({dashed}) => dashed)).toBe(true)
})

test('строит дробные и целые гармоники с разным начертанием', () => {
    const lines = buildHarmonicLines('rotation', 0, 25, false)
    expect(lines).toHaveLength(22)
    expect(lines.slice(0, 3)).toEqual([
        {frequencyHz: 10, dashed: true},
        {frequencyHz: 12.5, dashed: true},
        {frequencyHz: 25, dashed: false},
    ])
    expect(lines[11]).toEqual({frequencyHz: 250, dashed: false})
    expect(lines[12]).toEqual({frequencyHz: 275, dashed: true})
    expect(lines[21]).toEqual({frequencyHz: 500, dashed: true})
    expect(buildHarmonicLines('rotation', 0, 0, false)).toEqual([])
    expect(buildHarmonicLines('rotation', 0, Number.NaN, false)).toEqual([])
})
