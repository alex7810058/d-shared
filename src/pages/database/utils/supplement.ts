import {blockTypes, blockTypeValue, selectedBlockType} from '@/entities/aggregate'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {textValue, type DraftItem} from './utils'

const kinds: Record<string, string> = {
    'motor-async': 'async',
    'motor-sync': 'sync',
    'motor-ds': 'dc',
    gearbox: 'reducer',
    fan: 'fan',
    pump: 'pump',
    turbine: 'turbine',
    compressor: 'compressor',
}

/** Возвращает тип двигателя для карточки якоря по типу блока. */
export function motorKind(blockType: string) {
    return kinds[blockType] ?? 'unknown'
}

/** Находит тип блока, соответствующий выбранному в карточке якоря двигателю. */
export function anchorBlockType(kind: unknown) {
    return blockTypes.find((type) => motorKind(type.value) === kind)
}

function quantity(type: unknown) {
    return type === 'anchor' ? 'npoles' : type === 'hammers' ? 'count' : 'nblades'
}

/** У трёх видов довеска одно поле числа рабочих тел в CSupplDlg. */
export function changeSupplementType(item: DraftItem, type: string, blockType: string) {
    return {
        ...item,
        type,
        [quantity(type)]: item[quantity(item.type)],
        kind: type === 'anchor' ? motorKind(blockType) : 'unknown',
    }
}

/** Возвращает первое нарушение целочисленных диапазонов полей довеска. */
export function supplementError(item: DraftItem) {
    const inRange = (key: string, min: number, max: number) => {
        const value = textValue(item[key])
        return /^-?\d+$/.test(value) && Number(value) >= min && Number(value) <= max
    }
    if (!inRange(quantity(item.type), -100, 255))
        return item.type === 'anchor'
            ? 'Укажите целое число щеток от −100 до 255.'
            : 'Укажите целое число рабочих тел от −100 до 255.'
    if (item.type === 'anchor') {
        if (!inRange('nlamels', 0, 5000)) return 'Укажите целое число пазов статора от 0 до 5000.'
        if (!inRange('nsticks', 0, 5000))
            return 'Укажите целое число стержней или зубцов ротора от 0 до 5000.'
    }
}

/** Подтверждение якоря меняет его блок и довесок в одном черновике. */
export function applySupplement(
    draft: AggregateDraft,
    block: DraftItem | undefined,
    source: unknown[],
    item: DraftItem,
    previous?: DraftItem,
) {
    const type = item.type === 'anchor' ? anchorBlockType(item.kind) : undefined
    const supplements = previous
        ? source.map((row) => (row === previous ? item : row))
        : [...source, item]
    if (!block || !type) return {...draft, supplements}
    const current = blockTypeValue(block.type)
    // У старого блока с нераспознанным кодом якорь тоже показывает «Тип неизвестен».
    if (type.value === current || (!current && type.code === 0)) return {...draft, supplements}
    const blocks = draft.blocks.map((row) =>
        row.id === block.id ? {...row, type: selectedBlockType(row.type, type.value)} : row,
    )
    return {...draft, blocks, supplements}
}
