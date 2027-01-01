import {expect, test} from 'vitest'

import {manualFormSchema} from '../model/diagnosis-manual-input'
import {initialManualValues, submittedManualValues} from './manual-parameters'

test('Пропуск ручного значения не сдвигает ключи и не удаляет введённый ноль', () => {
    const field = {name: 'Ток', pointNo: 1, targetNo: 0}
    const fields = [
        {...field, key: 'A'.repeat(64), initialValue: 1.25},
        {...field, key: 'B'.repeat(64), pointNo: 2},
        {...field, key: 'C'.repeat(64), pointNo: 3, initialValue: 0},
    ]
    expect(initialManualValues(fields)).toEqual(['1,25', '', '0'])
    const {values} = manualFormSchema.parse({values: ['', '2,5', '0']})
    expect(submittedManualValues(fields, values)).toEqual([
        {key: 'B'.repeat(64), value: 2.5},
        {key: 'C'.repeat(64), value: 0},
    ])
})
