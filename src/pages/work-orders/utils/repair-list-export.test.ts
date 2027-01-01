import {expect, test} from 'vitest'

import type {RepairListData} from '../api/repair-list'
import {repairCsv, repairXml} from './repair-list-export'

const row = {
    houseId: 7,
    house: 'Цех & "Юг"',
    uid: 3,
    name: 'Насос; "А"\n<№2> 🚿',
    date: '2026-12-29T10:00:00+03:00',
    reason: 'Сильный дефект' as const,
}
const list: RepairListData = {
    placementId: 1,
    revision: 'r1',
    location: 'Завод',
    incomplete: false,
    items: [row, {...row, uid: 2, name: 'А'}, {...row, uid: 1, houseId: 8, name: 'Б\u0001'}],
}

test('CSV сохраняет кавычки, разделитель и перенос внутри поля, добавляет BOM и CRLF', () => {
    const date = new Date(row.date).toLocaleString('ru-RU')
    expect(repairCsv({...list, items: [row]})).toBe(
        '\uFEFF"Цех";"Агрегат";"Дата диагноза";"Основание";"Неполные данные по списку"\r\n' +
            '"Цех & ""Юг""";"Насос; ""А""\n<№2> 🚿";"' +
            date +
            '";"Сильный дефект";"Нет"\r\n',
    )
})

test.each(['=1+2', ' +3', '-1', '@A', '\tстрока', '\rстрока', '\nстрока', '\u200B=1', '＝3'])(
    'CSV защищает текст %j в обеих колонках',
    (value) => {
        const csv = repairCsv({...list, items: [{...row, house: value, name: value}]})
        expect(csv).toContain('"\'' + value + '";"\'' + value + '";')
    },
)

test('XML сохраняет группы одноимённых цехов, порядок, текст и допустимые символы XML 1.0', () => {
    const xml = new DOMParser().parseFromString(repairXml(list), 'application/xml')
    expect(xml.querySelector('parsererror')).toBeNull()
    expect(xml.documentElement.getAttribute('incomplete')).toBe('false')
    const houses = Array.from(xml.querySelectorAll('repairList > house'))
    expect(houses.map((h) => h.getAttribute('name'))).toEqual([row.house, row.house])
    expect(houses.map((h) => Array.from(h.children, (u) => u.getAttribute('name')))).toEqual([
        [row.name, 'А'],
        ['Б�'],
    ])
    expect(xml.querySelector('unit')?.getAttribute('reason')).toBe(row.reason)
})
