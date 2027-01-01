import {expect, test} from 'vitest'

import {parseRoutes} from '../../api/parsers'
import {wireRoute} from '../../Tests/fixtures'
import {applyFields} from '../../utils/utils'
import {validateDraft} from '../../utils/validation'
import {createDraftSchema} from '../draft-schema'

test('схема указывает функцию и сохраняет приоритет первой ошибки черновика', () => {
    const draft = parseRoutes([wireRoute], 12)[0]!
    draft.items[0]!.measurementConfig.standard = {
        ...wireRoute.items[0]!.measurementConfig.standard,
        fulcrumNo: 0,
        upperFreq: -1,
    }
    const result = createDraftSchema().safeParse(draft)
    expect(result.success).toBe(false)
    if (result.success) throw new Error('Ожидалась ошибка конфигурации')
    expect(result.error.issues[0]).toMatchObject({
        path: ['items', 0, 'measurementConfig'],
        message: 'Функция №81: номер опоры должен быть положительным целым.',
    })
    expect(validateDraft({...draft, name: ' '})).toBe('Укажите название маршрута.')
})

test('проверяет обязательную частоту и допускает ноль усреднений только в существующем сценарии СТД-3300', () => {
    const draft = parseRoutes([wireRoute], 12)[0]!
    const config = {...wireRoute.items[0]!.measurementConfig.standard, avgCount: 0}
    draft.items[0]!.measurementConfig.standard = config
    expect(validateDraft(draft)).toBe('Функция №81: некорректное число усреднений.')
    config.deviceType = 'STD3300'
    expect(validateDraft(draft)).toBe('')
    config.upperFreq = 0
    expect(validateDraft(draft)).toBe('Функция №81: верхняя частота должна быть больше нуля.')
})

test('отличает очищенное числовое поле черновика от допустимого сетевого значения', () => {
    const draft = parseRoutes([wireRoute], 12)[0]!
    draft.items = [applyFields(draft.items[0]!, {upperFreq: ''})]
    expect(validateDraft(draft)).toBe('Функция №81: верхняя частота должна быть больше нуля.')
})

test('запрещает сохранение повторяющихся слотов СТД-500, даже если функция выключена', () => {
    const draft = parseRoutes([wireRoute], 12)[0]!
    const item = draft.items[0]!
    item.measurementConfig.standard!.deviceType = 'STD500'
    item.measurementConfig.standard!.legacyAggregateIdentity = '2'
    draft.items = [item, {...structuredClone(item), id: -2, enabled: false}]
    const caps = {
        std500: true,
        directions: ['Vert', 'Horz', 'Axial'],
        modes: ['Ordinary', 'Rounded'],
    }
    expect(validateDraft(draft, caps)).toMatch(/повторяющ/i)
    draft.items.pop()
    expect(validateDraft(draft, caps)).not.toMatch(/повторяющ/i)
})
