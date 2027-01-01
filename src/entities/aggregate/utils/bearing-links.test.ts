import {expect, test} from 'vitest'

import {fulcrumBearingLetter} from './bearing-links'

test.each([
    {kinds: ['rolling', 'rolling'], expected: 'К'},
    {kinds: ['slide', 'slide'], expected: 'С'},
    {kinds: ['rolling', 'slide'], expected: 'К'},
    {kinds: ['rolling', undefined], expected: 'К'},
    {kinds: [], expected: undefined},
])('буква опоры для набора подшипников $kinds', ({kinds, expected}) => {
    const bearings = kinds.map((kind, i) => ({id: String(i), fulcrum: 'f1', kind}))
    expect(fulcrumBearingLetter(bearings, 'f1')).toBe(expected)
})
