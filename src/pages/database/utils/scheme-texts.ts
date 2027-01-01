import type {SchemeRect} from '@/entities/aggregate'

import type {DraftItem} from './utils'

export {parseSchemePixels, parseSchemeRect, getSchemeTexts} from '@/entities/aggregate'

/** Записывает положение прямоугольника в формате Vue. */
export function formatSchemeRect(rect: SchemeRect): string {
    const round = (value: number) => Number(value.toFixed(2))
    return `(${round(rect.x)}%, ${round(rect.y)}%)(${round(rect.x + rect.width)}%, ${round(rect.y + rect.height)}%)`
}

/** Обновляет текстовые пометки в служебной записи валов. */
export function setSchemeTexts(shafts: DraftItem[], texts: DraftItem[]): DraftItem[] {
    const existing = shafts.find((item) => item.id === '__fp__')
    const unrecognized = Array.isArray(existing?._texts)
        ? existing._texts.filter(
              (item: unknown) =>
                  !item ||
                  typeof item !== 'object' ||
                  !('id' in item) ||
                  typeof item.id !== 'string',
          )
        : []
    const marker = {
        ...(existing ?? {id: '__fp__', _fulcrum_placements: {}}),
        _texts: [...texts, ...unrecognized],
    }
    return existing
        ? shafts.map((item) => (item.id === '__fp__' ? marker : item))
        : [...shafts, marker]
}

/** Убирает пометки удалённой схемы, сохраняя пометки другой схемы. */
export function removeSchemeTextPlacements(
    texts: DraftItem[],
    scheme: 'functional' | 'cinematic',
): DraftItem[] {
    const other = scheme === 'functional' ? 'cinematic' : 'functional'
    return texts.flatMap((item) => {
        if (
            !item.placement ||
            typeof item.placement !== 'object' ||
            Array.isArray(item.placement) ||
            !(scheme in item.placement)
        )
            return [item]
        const placement = {...item.placement} as Record<string, unknown>
        delete placement[scheme]
        return typeof placement[other] === 'string' && placement[other]
            ? [{...item, placement}]
            : []
    })
}
