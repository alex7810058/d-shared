import {expect, test} from 'vitest'

import {machinePatch as propertyPatch} from '@/entities/machine-properties'

import {propertyFormSchema} from '../model/aggregate-properties'

const fields = propertyFormSchema('P13').shape

test('проверяет название без изменения введённого текста', () => {
    expect(fields.name.safeParse('   ').success).toBe(false)
    expect(fields.name.safeParse('а'.repeat(501)).success).toBe(false)
    expect(fields.name.parse(' Насос ')).toBe(' Насос ')
    expect(fields.name.parse('а'.repeat(500))).toHaveLength(500)
})

test('принимает целое число дней от 0 до 32767 включительно', () => {
    for (const days of [0, 1, 32767]) expect(fields.maxInspectIntervalDays.parse(days)).toBe(days)
    for (const days of [NaN, -1, 1.5, 32768])
        expect(fields.maxInspectIntervalDays.safeParse(days).success).toBe(false)
})

test('отправляет только изменённые поля, не включая скрытые свойства', () => {
    const before = {
        unitid: 'P13',
        name: 'Насос',
        isVertical: false,
        masterShaftNo: null,
        maxInspectIntervalDays: 0,
        monitoring: false,
        reportId: -1,
    }
    const values = propertyFormSchema(before.unitid).parse({
        ...before,
        rootIcons: {small: null, large: null},
        templateName: 'Новый',
        tcatalog: 'ABC',
    })
    expect(values).toEqual(before)
    expect(propertyPatch(before, {...before, unitid: 'p13'})).toEqual({unitid: 'p13'})
    expect(propertyPatch(before, before)).toEqual({})
})
