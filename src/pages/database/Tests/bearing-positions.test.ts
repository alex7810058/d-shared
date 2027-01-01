import {expect, test} from 'vitest'

import {applyBearing, removeBearing} from '../utils/bearing-positions'

const rolling = {id: 'a', kind: 'rolling', fulcrum: 'f1'}
const slide = {id: 'b', kind: 'slide', fulcrum: 'f1'}
const other = {id: 'c', kind: 'slide', fulcrum: 'f2'}
const sentinel = {id: '__fp__'}
const added = {id: 'new', kind: 'rolling', fulcrum: 'f1'}

test('добавление второго подшипника даёт единственному прежнему позицию 0 без изменения исходника', () => {
    const source = [other, sentinel, rolling]
    expect(applyBearing(source, [rolling], slide)).toEqual([
        other,
        sentinel,
        {...rolling, rawTargetNo: 0},
        {...slide, rawTargetNo: 1},
    ])
    for (const item of source) expect(item).not.toHaveProperty('rawTargetNo')
})

test('при добавлении, замене и удалении учитывает общую нумерацию опоры, даже если API вернул строки не по порядку', () => {
    const first = {...rolling, rawTargetNo: 0}
    const second = {...slide, rawTargetNo: 1}
    const source = [second, other, first]
    const linked = [second, first]
    expect(applyBearing(source, linked, added)).toEqual([...source, {...added, rawTargetNo: 2}])
    const replacement = {...added, id: second.id}
    expect(applyBearing(source, linked, replacement)).toEqual([
        {...replacement, rawTargetNo: 1},
        other,
        first,
    ])
    expect(removeBearing(source, linked, first)).toEqual([{...second, rawTargetNo: 0}, other])
    expect(removeBearing(source, linked, second)).toEqual([other, first])
    expect(second.rawTargetNo).toBe(1)
})

test.each([
    [undefined, undefined],
    [1, 1],
    [1, undefined],
    [0, 2],
    [0, '1'],
])('не угадывает неоднозначные позиции %s и %s', (left, right) => {
    const a = {...rolling, rawTargetNo: left},
        b = {...slide, rawTargetNo: right}
    const linked = [a, b]
    expect(applyBearing(linked, linked, added)).toEqual([a, b, added])
    expect(removeBearing(linked, linked, a)).toEqual([b])
})
