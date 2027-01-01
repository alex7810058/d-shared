import type {AggregateConfiguration, AggregateItem} from '../model/configuration'
import type {SchemeMode} from '../model/schemes'

function textValue(value: unknown): string {
    return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

/** Читает вложенные записи, не изменяя исходную коллекцию. */
export function nestedItems(value: unknown): AggregateItem[] {
    return Array.isArray(value)
        ? value.filter(
              (row): row is AggregateItem =>
                  !!row && typeof row === 'object' && typeof row.id === 'string',
          )
        : []
}

/** Формирует отображаемое название довеска по его параметрам. */
export function supplementName(item: AggregateItem): string {
    if (item.type === 'anchor') return `Якорь ${textValue(item.npoles)}/${textValue(item.nlamels)}`
    const count = textValue(item.type === 'hammers' ? item.count : item.nblades)
    return `${item.type === 'hammers' ? 'Молотки' : 'Колесо'}${count && count !== '0' ? ` ${count}` : ''}`
}
/** Читает текстовые пометки из служебной записи валов. */
export function getSchemeTexts(shafts: AggregateItem[]): AggregateItem[] {
    return nestedItems(shafts.find((item) => item.id === '__fp__')?._texts)
}

/** Возвращает элементы выбранного типа для отображения на схемах. */
export function schemeElements(unit: AggregateConfiguration, mode: SchemeMode): AggregateItem[] {
    if (mode === 'shaft') return unit.shafts.filter((row) => row.id !== '__fp__')
    if (mode === 'fulcrum') {
        const placements = unit.shafts.find((row) => row.id === '__fp__')?._fulcrum_placements
        const saved =
            placements && typeof placements === 'object' && !Array.isArray(placements)
                ? (placements as Record<string, unknown>)
                : {}
        return unit.fulcrums
            .filter((row) => row.id !== '__fp__')
            .map((row) => {
                const entry = saved[row.id]
                if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return row
                const value = entry as Record<string, unknown>
                return {
                    ...row,
                    ...(row.number === undefined || row.number === null || row.number === ''
                        ? typeof value.number === 'string' || typeof value.number === 'number'
                            ? {number: value.number}
                            : {}
                        : {}),
                    placement:
                        value.placement ??
                        ('functional' in value || 'cinematic' in value ? value : row.placement),
                }
            })
    }
    if (mode === 'transmission') return unit.transmissions
    if (mode === 'supplement') return nestedItems(unit.supplements)
    return Array.isArray(unit.texts) ? nestedItems(unit.texts) : getSchemeTexts(unit.shafts)
}

/** Формирует подпись элемента в списке схемы. */
export function schemeElementName(item: AggregateItem, mode: SchemeMode): string {
    if (mode === 'supplement') return supplementName(item)
    const number = textValue(item.number)
    const rawName = textValue(item.name)
    const name =
        (mode === 'fulcrum' && /^Опора\s*\d*$/.test(rawName.trim()) ? '' : rawName) ||
        textValue(item.text) ||
        (mode === 'shaft'
            ? `Вал ${number}`
            : mode === 'fulcrum'
              ? `Опора ${number}`
              : mode === 'text'
                ? 'Текст'
                : 'Передача')
    return number && (mode === 'shaft' || mode === 'fulcrum') ? `${number}. ${name}` : name
}
