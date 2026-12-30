import {expect, test} from 'vitest'
import {z} from 'zod'

import {jsonObjectSchema, parseSchema, positiveIdSchema} from '../index'

test('сохраняет вложенный JSON и не преобразует строковые идентификаторы', () => {
    const value = {extension: {values: [1, 'x', null, false]}}
    expect(jsonObjectSchema.parse(value)).toEqual(value)
    expect(positiveIdSchema.safeParse('12').success).toBe(false)
    expect(positiveIdSchema.safeParse(Number.MAX_SAFE_INTEGER + 1).success).toBe(false)
    expect(jsonObjectSchema.safeParse({value: undefined}).success).toBe(false)
    expect(jsonObjectSchema.safeParse({value: Infinity}).success).toBe(false)
})

test('ошибка схемы содержит русский текст и точный путь до вложенного поля', () => {
    const schema = z.array(z.object({id: z.number()}))
    expect(() => parseSchema(schema, [{id: '5'}], 'Некорректный ответ API', 'unit')).toThrow(
        'Некорректный ответ API: unit[0].id',
    )
})
