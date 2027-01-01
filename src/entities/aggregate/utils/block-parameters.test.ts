import {expect, test} from 'vitest'

import {blockTypeValue, selectedBlockType, readBlock} from './block-parameters'

test.each(
    [
        'unknown',
        'motor-async',
        'motor-sync',
        'motor-ds',
        'gearbox',
        'fan',
        'pump',
        'turbine',
        'compressor',
    ].map((value, code) => ({value, code})),
)('тип $code соответствует $value при чтении и выборе в форме', ({value, code}) => {
    expect(blockTypeValue(code)).toBe(value)
    expect(readBlock({id: 'b', type: {value, label: 'Подпись'}}).type).toBe(code)
    expect(selectedBlockType(undefined, value)).toBe(code)
})

test('при выборе типа в форме сохраняется расширение объекта', () => {
    expect(selectedBlockType({value: 'fan', label: 'Вентилятор', series: 7}, 'pump')).toEqual({
        value: 'pump',
        label: 'Насос',
        series: 7,
    })
})
