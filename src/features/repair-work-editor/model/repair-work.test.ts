import {expect, test} from 'vitest'

import type {CatalogItem} from '@/entities/catalog'

import {repairWorkSchema, repairWorkValues, repairWorkText} from './repair-work'

const item: CatalogItem = {
    id: 33,
    catalog_id: 3,
    catalog_category_id: null,
    parent_id: 4,
    name: 'Осмотреть опору',
    ciid: '1.',
    path: null,
    order_index: 0,
    deleted_at: null,
    details: null,
}

test.each(['1.', null])('можно сохранить название при прежнем коде %s', (ciid) => {
    const schema = repairWorkSchema({item: {...item, ciid}})
    const code = ciid ?? ''
    expect(schema.parse({code, name: '  Проверить\nкрепление  '})).toEqual({
        code,
        name: 'Проверить\nкрепление',
    })
})

test('при смене кода проверяются формат и непустое название', () => {
    const schema = repairWorkSchema({item: {...item, ciid: '1'}})
    expect(schema.safeParse({code: '1.', name: item.name}).success).toBe(false)
    expect(schema.safeParse({code: '1.2', name: '  '}).success).toBe(false)
    expect(schema.parse({code: ' 1.2 ', name: item.name})).toEqual({code: '1.2', name: item.name})
})

test('для силы дефекта используется только отдельное слово перед названием', () => {
    const draft = repairWorkValues({...item, name: '1. сИльный   Заменить вал'})
    expect(draft).toEqual({code: '1.', strength: 'Сильный', name: 'Заменить вал'})
    expect(repairWorkText({...draft, strength: 'Средний'})).toBe('Средний Заменить вал')
    expect(repairWorkText({...draft, strength: 'Всегда'})).toBe('Заменить вал')
    expect(repairWorkValues({...item, name: '1. СреднийВал'}).strength).toBe('Всегда')
    expect(repairWorkValues({...item, name: '1.Средний Проверить'})).toEqual({
        code: '1.',
        strength: 'Средний',
        name: 'Проверить',
    })
    expect(repairWorkValues({...item, name: '1. Сильный'})).toEqual({
        code: '1.',
        strength: 'Всегда',
        name: 'Сильный',
    })
})
