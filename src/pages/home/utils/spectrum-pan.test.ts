import {expect, test} from 'vitest'

import {panSpectrumRange} from './spectrum-pan'

test('ограничивает участок по границам без дополнительного сдвига', () => {
    const bounds = {start: 0, end: 50}
    const inside = {start: 10, end: 30}
    expect(panSpectrumRange(inside, bounds, 0)).toBe(inside)
    expect(panSpectrumRange({start: 70, end: 90}, bounds, 0)).toEqual({start: 30, end: 50})
    expect(panSpectrumRange({start: -30, end: -10}, bounds, 0)).toEqual({start: 0, end: 20})
    expect(panSpectrumRange({start: 0, end: 60}, bounds, 0)).toBeUndefined()
    const edge = {start: 30, end: 50}
    expect(panSpectrumRange(edge, bounds, 1)).toBe(edge)
})
