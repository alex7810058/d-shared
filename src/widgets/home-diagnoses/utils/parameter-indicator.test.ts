import {expect, test} from 'vitest'

import {parameterIndicator} from './parameter-indicator'

test.each([
    {value: null, label: 'Значение параметра не определено'},
    {value: Number.NaN, label: 'Значение параметра не определено'},
    {value: 0, label: 'Состояние параметра не определено'},
])('подсказка при значении $value без уставок', ({value, label}) => {
    expect(parameterIndicator({name: 'R', low: null, high: null, value})).toEqual({
        status: 'unknown',
        progress: null,
        label,
    })
})
