import {expect, test} from 'vitest'

import {std3300RouteName} from '../../../utils/utils'

test('формирует имена СТД-3300 по параметрам Legacy', () => {
    expect(std3300RouteName({inputKind: 'Signal', mode: 'Ordinary', upperFreq: 2000})).toBe(
        'Си2000п',
    )
    expect(
        std3300RouteName({inputKind: 'Signal', mode: 'Rounded', upperFreq: 1000, filterFreq: 2}),
    ).toBe('Си1000о2.0')
    expect(std3300RouteName({inputKind: 'Scalar', mode: 'WaveRms', units: 'Speed'})).toBe(
        'СкRMS_Си_мм/с',
    )
    expect(std3300RouteName({inputKind: 'Scalar', mode: 'AbsolutePeak', units: 'Accel'})).toBe(
        'СкPeak_м/с2',
    )
    expect(std3300RouteName({inputKind: 'Scalar', mode: 'Frequency'})).toBe('СкFreq')
    expect(
        std3300RouteName({
            inputKind: 'Scalar',
            mode: 'AbsoluteRms',
            units: 'Speed',
            upperFreq: 1000,
        }),
    ).toBe('СкRMS_мм/с (15-1000Гц)')
    expect(std3300RouteName({inputKind: 'Signal', mode: 'Ordinary', upperFreq: null})).toBeNull()
})
