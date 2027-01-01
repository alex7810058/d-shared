import {expect, test} from 'vitest'

import {templateForm} from '../model/template'
import {reportConditions, templateDefaults} from './utils'

test.each([
    [1, 'малая', 1, 'Вероятность от уровня «малая» и сила от 1'],
    [2, 'средняя', 2, 'Вероятность от уровня «средняя» и сила от 2'],
    [3, 'большая', 4, 'Вероятность от уровня «большая» и сила от 4'],
] as const)('профиль %i показывает оба порога из каталога', (id, minPrb, minStrength, text) => {
    expect(
        reportConditions({id, minPrb, minStrength, name: 'Протокол', template: 'DiagReport'}),
    ).toBe(text)
})

test.each([0.0000001, 2.5, 1e21])('Копия принимает исходную силу %s', (minStrength) => {
    const source = {
        id: 1,
        name: 'Форма',
        minPrb: 'малая',
        minStrength,
        template: 'DiagReport',
    } as const
    expect(templateForm.parse(templateDefaults(source, [source])).minStrength).toBe(minStrength)
})

test('Копия не меняет блоки исходной формы и выбирает свободное имя в пределах 120 символов', () => {
    const source = {
        id: 1000000000,
        minPrb: 'средняя',
        minStrength: 2.5,
        name: 'А'.repeat(120),
        template: 'DiagReport',
        blocks: {scheme: false, vibration: true, recommendations: false, forecast: true},
    } as const
    const first = templateDefaults(source, [source])
    const second = templateDefaults(source, [source, {...source, name: first.name}])
    expect(second.name).toHaveLength(120)
    expect(second.name.endsWith('(копия 2)')).toBe(true)
    expect(second.minStrength).toBe('2,5')
    expect(reportConditions(source)).toContain('сила от 2,5')
    second.blocks.scheme = true
    expect(source.blocks.scheme).toBe(false)
})
