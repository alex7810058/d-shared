import type {AggregateDraft} from '../api/aggregate-draft-api'

export type DraftCollection = 'blocks' | 'shafts' | 'transmissions' | 'fulcrums'
export type DraftItem = AggregateDraft['blocks'][number]

// Индекс соответствует числовому sfMode в API.
export const shaftCalculationModes = ['without_supports', 'with_shafts', 'with_supports'] as const

/** Возвращает текст поля без неявного преобразования объектов. */
export function textValue(value: unknown): string {
    return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

/** Читает ссылку в строковом формате и в формате Select. */
export function referenceValue(value: unknown): string {
    if (value && typeof value === 'object' && 'value' in value) return textValue(value.value)
    if (value && typeof value === 'object' && 'id' in value) return textValue(value.id)
    return textValue(value)
}

/** Отношение частоты ведомого вала к частоте ведущего. */
export function transmissionRatio(item: DraftItem): string {
    if (item.type === 'sleeve') return '1'
    if (referenceValue(item.transmissionRatio) !== 'by_teeth') return textValue(item.ratio)
    const driving = Number(textValue(item.drivingElement))
    const driven = Number(textValue(item.drivenElement))
    const ratio = driving / driven
    return Number.isFinite(ratio) && ratio !== 0 ? String(ratio) : ''
}

/** Определяет блок опоры, в том числе через её вал. */
export function itemBlock(unit: AggregateDraft, item: DraftItem): string {
    const shaft = unit.shafts.find((s) => s.id === referenceValue(item.shaft ?? item.shaftId))
    return (
        referenceValue(shaft?.block ?? shaft?.blockId) || referenceValue(item.block ?? item.blockId)
    )
}
