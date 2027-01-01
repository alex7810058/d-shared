import {expect, test} from 'vitest'

import {schemeReadings} from './scheme-readings'

const archived = [
    {id: 'f', blockId: 'a', order: 1, pointNo: 1},
    {id: 'g', blockId: 'a', order: 2, pointNo: 2},
]
const values = {
    spinFrequencies: {1: 50, 2: 24},
    vibrations: [
        {direction: 'В' as const, fulcrumNumber: 1, value: 8},
        {direction: 'О' as const, fulcrumNumber: 2, value: 2},
    ],
}
const current = [
    {id: 'f', number: 2},
    {id: 'g', number: 1},
]

test('при обмене номерами частота и виброскорость следуют за самой опорой', () => {
    expect(schemeReadings(current, archived, values)).toEqual({
        spinFrequencies: {1: 24, 2: 50},
        vibrations: [
            {direction: 'В', fulcrumNumber: 2, value: 8},
            {direction: 'О', fulcrumNumber: 1, value: 2},
        ],
    })
    expect(values.spinFrequencies).toEqual({1: 50, 2: 24})
})
test('чужая опора со старым номером и неоднозначный номер не получают показания', () => {
    expect(schemeReadings([{id: 'other', number: 1}], archived, values)).toEqual({
        spinFrequencies: {},
        vibrations: [],
    })
    expect(
        schemeReadings([...current, {id: 'x', number: 2}], archived, values).spinFrequencies,
    ).toEqual({1: 24})
    expect(
        schemeReadings(current, [...archived, {...archived[0]!, id: 'x'}], values).spinFrequencies,
    ).toEqual({1: 24})
})
test('для старого архива без снимка сохраняются уже перенумерованные строки архива', () => {
    expect(schemeReadings(current, undefined, values)).toEqual(values)
})
