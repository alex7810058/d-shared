import {expect, test} from 'vitest'

import {calculationStandardFamily} from './calculation-standard-family'

test('распознаёт стандарт СТД-3300, сохраняя прежний формат без признака', () => {
    expect(calculationStandardFamily({std3300CalculationStandard: true})).toBe('STD3300')
    expect(calculationStandardFamily({std3300CalculationStandard: false})).toBeUndefined()
    expect(calculationStandardFamily({std510CalculationStandard: true})).toBe('STD510')
})

test('требует явного признака стандарта Falcon в расчётном маршруте', () => {
    expect(calculationStandardFamily({falconCalculationStandard: true})).toBe('FALCON')
    expect(calculationStandardFamily({falconCalculationStandard: false})).toBeUndefined()
    expect(calculationStandardFamily({targetDeviceTypeCode: 16})).toBeUndefined()
})
