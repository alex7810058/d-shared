import {z} from 'zod'

import {schemeElements, schemeNoteOffset, type SchemeAnnotation} from '@/entities/aggregate'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {patchSchemeText, withNoteChange, withSchemeTexts} from '../utils/aggregate-schemes'
import {aggregateDraftApi, type AggregateDraft} from './aggregate-draft-api'

function annotation(unit: AggregateDraft, change: SchemeAnnotation) {
    const items = schemeElements(unit, change.kind === 'note' ? 'fulcrum' : 'text')
    const matches = items.filter((item) => item.id === change.id)
    if (matches.length !== 1) throw Error('Не удалось однозначно определить пометку на схеме.')
    return matches[0]!
}

function applyAnnotation(unit: AggregateDraft, change: SchemeAnnotation) {
    const item = annotation(unit, change)
    return change.kind === 'note'
        ? withNoteChange(unit, item, change.scheme, {showArrow: change.showArrow})
        : withSchemeTexts(
              unit,
              patchSchemeText(schemeElements(unit, 'text'), change.id, {text: change.text}),
          )
}

/** Записывает весь набор пометок в __fp__ одним запросом и сверяет каждую после чтения. */
export async function saveSchemeAnnotation(
    uid: number,
    change: SchemeAnnotation | readonly SchemeAnnotation[],
    isCurrent: () => boolean = () => true,
) {
    const read = async () => aggregateDraftApi.parse(await aggregateDraftApi.read(uid), uid)
    const unit = await read()
    if (!isCurrent()) throw Error('Сессия завершена.')
    const changes = 'kind' in change ? [change] : change
    const next = changes.reduce(applyAnnotation, unit)
    await diezApi.request(
        {
            iface: apiIfaces.unit,
            method: apiMethods.update,
            data: {id: uid, shafts: JSON.stringify(next.shafts)},
        },
        (value) => z.object({id: z.literal(uid)}).parse(value),
        {isCurrent},
    )
    if (!isCurrent()) throw Error('Сессия завершена.')
    const saved = await read()
    for (const item of changes) {
        const result = annotation(saved, item)
        const matches =
            item.kind === 'note'
                ? (schemeNoteOffset(result, item.scheme).showArrow ?? true) === item.showArrow
                : result.text === item.text
        if (!matches) throw Error('Сервер не подтвердил изменение пометки на схеме.')
    }
    return saved
}
