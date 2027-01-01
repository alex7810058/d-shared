import {textValue, type DraftItem} from './utils'

/** Поля одной и той же оси в редакторе и импортированной опоре Ref. */
export const sensitivityAliases = {
    verticalSensitivity: 'vSensibility',
    horizontalSensitivity: 'hSensibility',
    axialSensitivity: 'aSensibility',
} as const

/** При записи сохраняет формат опоры и согласует обе записи изменённой оси. */
export function syncFulcrumSensitivity(item: DraftItem, original: DraftItem | undefined) {
    if (!original) return
    for (const [field, alias] of Object.entries(sensitivityAliases)) {
        if (!Object.hasOwn(original, alias) || item[field] === original[field]) continue
        const text = textValue(item[field]).trim().replace(',', '.')
        const valid = text !== '' && Number.isFinite(Number(text))
        item[alias] = valid ? Number(text) : ''
        if (Object.hasOwn(original, field)) item[field] = valid ? text : ''
        else delete item[field]
    }
}
