import type {AggregateItem} from '../model/aggregate-item'

// Коды IDC_TYPE из IDD_BLOCK_GENERAL в UnitCfg.rc. Число не зависит от порядка выдачи списка.
export const blockTypes = [
    {code: 0, value: 'unknown', label: 'Тип неизвестен'},
    {code: 1, value: 'motor-async', label: 'Двигатель асинхронный'},
    {code: 2, value: 'motor-sync', label: 'Двигатель синхронный'},
    {code: 3, value: 'motor-ds', label: 'Двигатель постоянного тока'},
    {code: 4, value: 'gearbox', label: 'Редуктор'},
    {code: 5, value: 'fan', label: 'Вентилятор'},
    {code: 6, value: 'pump', label: 'Насос'},
    {code: 7, value: 'turbine', label: 'Турбина'},
    {code: 8, value: 'compressor', label: 'Компрессор'},
]

function numeric(value: unknown) {
    if (
        typeof value !== 'string' ||
        !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())
    )
        return value
    const n = Number(value)
    return Number.isFinite(n) && (!Number.isInteger(n) || Number.isSafeInteger(n)) ? n : value
}

function blockType(type: unknown) {
    const key = numeric(type && typeof type === 'object' && 'value' in type ? type.value : type)
    return blockTypes.find((option) => option.code === key || option.value === key)
}

/** Выбирает пункт формы по коду Ref или сохранённому значению прежней формы. */
export function blockTypeValue(type: unknown) {
    return blockType(type)?.value ?? ''
}

/** Хранит код типа, сохраняя расширения ранее записанного объекта при смене типа. */
export function selectedBlockType(previous: unknown, value: string) {
    const option = blockType(value)
    if (!option) return previous
    if (hasTypeDetails(previous)) return {...previous, value: option.value, label: option.label}
    return option.code
}

function hasTypeDetails(type: unknown): type is Record<string, unknown> {
    return (
        !!type &&
        typeof type === 'object' &&
        Object.keys(type).some((key) => key !== 'label' && key !== 'value')
    )
}

const aliases = [
    ['blockNumber', 'number', 'номер блока'],
    ['btwRepair', 'maintenancePeriod', 'межремонтный период'],
    ['foMin', 'lowerBound', 'нижняя граница'],
    ['foMax', 'upperBound', 'верхняя граница'],
] as const

/** Явное изменение одного параметра заменяет также его прежнее представление. */
export function patchBlock(block: AggregateItem, key: string, value: unknown): AggregateItem {
    const parameter = aliases.find(([field, alias]) => field === key || alias === key)
    if (!parameter) return {...block, [key]: value}
    const [field, alias] = parameter
    const next = {
        ...block,
        [field]: field === 'btwRepair' ? (value === '' ? null : numeric(value)) : value,
    }
    delete next[alias]
    return next
}

function present(value: unknown) {
    return value != null && !(typeof value === 'string' && !value.trim())
}

/** Расхождение значений требует явного выбора в поле блока. */
export class BlockFieldConflictError extends Error {}

function normalizeBlock(block: AggregateItem, write: boolean): AggregateItem {
    if (block.id === '__fp__') return {...block}
    const next = {...block}
    if (!hasTypeDetails(block.type)) {
        const option = blockType(block.type)
        if (option) next.type = option.code
    }
    for (const [field, alias, label] of aliases) {
        if (!Object.hasOwn(block, field) && !Object.hasOwn(block, alias)) continue
        const current = numeric(block[field])
        const old = numeric(block[alias])
        if (present(current) && present(old) && current !== old) {
            if (write) {
                const name = typeof block.name === 'string' && block.name ? block.name : block.id
                const values =
                    typeof current === 'number' && typeof old === 'number'
                        ? ` (${current} и ${old})`
                        : ''
                throw new BlockFieldConflictError(
                    `У блока «${name}» указаны разные значения поля «${label}»${values}. Укажите нужное значение в форме.`,
                )
            }
            continue
        }
        next[field] = present(current) || !Object.hasOwn(block, alias) ? current : old
        delete next[alias]
    }
    return next
}

/** При чтении оставляет противоречивые поля доступными для исправления. */
export function readBlock(block: AggregateItem) {
    return normalizeBlock(block, false)
}

/** Проверяет однозначность значений перед записью или сверкой копии. */
export function canonicalBlock(block: AggregateItem) {
    return normalizeBlock(block, true)
}
