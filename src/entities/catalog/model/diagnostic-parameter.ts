import type {CatalogItem} from './types'

// Индекс в таблице целей Legacy (g_tgtInfo) хранится в ДП, идентификатор класса — в правиле.
const targets = [
    {targetClassId: 155, label: 'Подшипник'},
    {targetClassId: 156, label: 'Подшипник качения'},
    {targetClassId: 157, label: 'Подшипник скольжения'},
    {targetClassId: 167, label: 'Опора'},
    {targetClassId: 168, label: 'Вал'},
    {targetClassId: 162, label: 'Передача'},
    {targetClassId: 163, label: 'Зубчатая передача'},
    {targetClassId: 164, label: 'Муфта'},
    {targetClassId: 158, label: 'Довесок'},
    {targetClassId: 159, label: 'Рабочее колесо'},
    {targetClassId: 160, label: 'Якорь'},
    {targetClassId: 161, label: 'Молотки'},
    {targetClassId: 170, label: 'Блок'},
    {targetClassId: 165, label: 'Ременная передача'},
]

const parameterTypes = new Map([
    ['u', 'Функция параметров (U)'],
    ['rms', 'СКЗ амплитуды'],
    ['a', 'Амплитуда (A)'],
    ['r', 'Отношение амплитуды к фону (R)'],
    ['d', 'Глубина модуляции (D)'],
    ['m', 'Сумма параметров, превысивших уставку (M)'],
    ['excess', 'Эксцесс одного параметра над другими'],
    ['slide', 'Отношение амплитуды к фону для частоты скольжения'],
    ['tech', 'Технологический параметр'],
    ['scalar', 'Скалярный параметр'],
    ['signalrms', 'СКЗ из сигнала'],
    ['signalpeak', 'Пик из сигнала'],
])

const schemeByCode = new Map([
    ['1', 'u'],
    ['2', 'rms'],
    ['4', 'a'],
    ['5', 'r'],
    ['6', 'd'],
    ['7', 'm'],
    ['8', 'excess'],
    ['9', 'slide'],
    ['10', 'tech'],
    ['11', 'scalar'],
    ['12', 'signalrms'],
    ['13', 'signalpeak'],
    ['user', 'u'],
])

const displayLabels: Record<string, string> = {
    '8': 'Эксцесс одного параметра над другими (Excess)',
    '9': 'Отношение амплитуды к фону для частоты скольжения (Rск)',
    '10': 'Технологические параметры',
    '11': 'Скалярные параметры',
}

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {}
}

function text(value: unknown) {
    return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

export const userParameterContract = 'dies-user-diagnostic-parameter-v1'

/** Имя в формулах и правилах сохраняет обычные косые черты, заменённые в дереве. */
export function parameterName(item: CatalogItem) {
    const details = record(item.details)
    const name = details.contract === userParameterContract ? details.name : details.sourceName
    if (typeof name === 'string' && name.trim()) return name
    return typeof details.name === 'string' && details.name.trim() ? details.name : item.name
}

/** В штатных ДП номер расчёта хранится в ciid, в пользовательских v1 он равен ID строки. */
export function parameterRuntimeId(item: CatalogItem) {
    if (item.deleted_at) return
    const code = item.ciid ?? ''
    if (/^[1-9]\d*$/.test(code) && Number(code) <= 2147483647) return Number(code)
    const details = record(item.details)
    if (
        code.startsWith('user-dp:') &&
        details.contract === userParameterContract &&
        typeof details.name === 'string' &&
        details.name.trim() &&
        Number.isInteger(item.id) &&
        item.id > 0 &&
        item.id <= 2147483647
    )
        return item.id
}

export const diagnosticParameterTypes = [...schemeByCode]
    .filter(([code]) => code !== 'user')
    .map(([value, key]) => {
        const label = parameterTypes.get(key) ?? key
        return {value, label, displayLabel: displayLabels[value] ?? label}
    })

export const diagnosticParameterTargets = targets.map((target, index) => ({
    value: String(index),
    ...target,
}))

export const diagnosticTargetNames: ReadonlyMap<string, string> = new Map(
    targets.map(({targetClassId, label}) => [String(targetClassId), label]),
)

/** Читает код схемы расчёта независимо от имени и кода модели. */
export function diagnosticParameterScheme(details: unknown) {
    const data = record(details)
    const processor = record(data.processor)
    const schemes = [data.processorScheme, processor.scheme, processor.schemeName, data.paramType]
        .map(text)
        .filter(Boolean)
    for (const scheme of schemes) {
        const key = scheme.toLowerCase()
        const label = parameterTypes.get(schemeByCode.get(key) ?? key)
        const option = diagnosticParameterTypes.find(
            (type) => type.label === label || type.label.toLowerCase() === key,
        )
        if (option) return option.value
    }
    return schemes[0] ?? ''
}

/** Читает тип расчёта и целевой элемент из сохранённых свойств диагностического параметра. */
export function diagnosticParameterFacets(details: unknown) {
    const data = record(details)
    const code = diagnosticParameterScheme(data)
    const target = text(data.targetEntryNumber)
    return {
        type: diagnosticParameterTypes.find((option) => option.value === code)?.label ?? code,
        target: target ? (targets[Number(target)]?.label ?? target) : '',
    }
}
