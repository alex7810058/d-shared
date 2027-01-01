import type {RepairListData} from '../api/repair-list'

/** Отображает дату диагноза одинаково в таблице и в обоих файлах. */
export function diagnosisDate(date: string) {
    return new Date(date).toLocaleString('ru-RU')
}

function csvCell(value: string) {
    // Кавычки защищают разделители, но сами по себе не отключают вычисление формул.
    const unsafe = /^[\t\r\n]|^[\s\p{Cf}]*[=+@＝＋－＠-]/u.test(value)
    return '"' + (unsafe ? "'" : '') + value.replaceAll('"', '""') + '"'
}

/** Записывает CSV с BOM и разделителем для русской локали электронных таблиц. */
export function repairCsv({items, incomplete}: RepairListData) {
    const rows = [
        ['Цех', 'Агрегат', 'Дата диагноза', 'Основание', 'Неполные данные по списку'],
        ...items.map((item) => [
            item.house,
            item.name,
            diagnosisDate(item.date),
            item.reason,
            incomplete ? 'Да' : 'Нет',
        ]),
    ]
    return '\uFEFF' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n'
}

function xmlText(value: string) {
    // XML 1.0 допускает из младших управляющих символов только табуляцию и переводы строк.
    return value.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD')
}

/** Повторяет границы групп таблицы даже при совпадающих названиях разных цехов. */
export function repairXml({items, incomplete}: RepairListData) {
    const doc = document.implementation.createDocument(null, 'repairList')
    const root = doc.documentElement
    root.setAttribute('incomplete', String(incomplete))
    let house = doc.createElement('house')
    items.forEach((item, index) => {
        if (items[index - 1]?.houseId !== item.houseId) {
            house = doc.createElement('house')
            house.setAttribute('name', xmlText(item.house))
            root.append(house)
        }
        const unit = doc.createElement('unit')
        unit.setAttribute('name', xmlText(item.name))
        unit.setAttribute('diagnosisDate', diagnosisDate(item.date))
        unit.setAttribute('reason', item.reason)
        house.append(unit)
    })
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(doc)
}
