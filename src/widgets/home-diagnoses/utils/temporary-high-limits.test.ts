import {expect, test} from 'vitest'

import {updateTemporaryHighLimits} from './utils'

test('Уставка всего агрегата затрагивает только доступные параметры с выбранной целью', () => {
    const row = {
        fulcrumId: 'f1',
        referenceParameterId: 7,
        targetNo: 0,
        pointNo: 1,
        enabled: true,
        processorName: 'Амплитуда',
        highLimit: null,
    }
    const rows = [
        row,
        {...row, fulcrumId: 'f2', pointNo: 2},
        {...row, fulcrumId: 'f3', pointNo: 3, reason: 'Неоднозначный адрес'},
        {...row, fulcrumId: 'f4', pointNo: 4, highLimit: undefined},
        {...row, targetNo: 1},
    ]
    const other = {fulcrumId: 'f1', referenceParameterId: 7, targetNo: 1, highLimit: 5}
    const next = updateTemporaryHighLimits([other], rows, row, true, 9)
    const first = {...other, targetNo: 0, highLimit: 9}
    const second = {...first, fulcrumId: 'f2'}
    expect(next).toEqual([other, first, second])
    expect(updateTemporaryHighLimits(next, rows, row, false, null)).toEqual([other, second])
    expect(updateTemporaryHighLimits(next, rows, row, true, null)).toEqual([other])
})
