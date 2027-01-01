import {createDraftSchema} from '../model/draft-schema'
import type {EditorCapabilities, MeasureRoute} from '../model/types'
import {directionLabel, std500ModeLabel, unwrap} from './utils'

/** Ограничивает запись пустых определений, пока сервер не поддерживает удаление по правилам Legacy. */
export function std500EmptySaveReason(route: MeasureRoute, capabilities?: EditorCapabilities) {
    if (route.items.length) return ''
    const kind = capabilities?.routeKinds?.find(
        (entry) => entry.routeTypeId === route.routeTypeId,
    )?.kind
    return kind === 'SPECIAL' || kind === 'RMS'
        ? 'Удаление пустого маршрута СТД-500 пока недоступно. Оставьте хотя бы одну функцию или отмените изменения.'
        : ''
}

/** Возвращает первую ошибку черновика, проверенного схемой Zod. */
export function validateDraft(route: MeasureRoute, capabilities?: EditorCapabilities): string {
    const result = createDraftSchema(capabilities).safeParse(route)
    if (!result.success) return result.error.issues[0]!.message
    const slots = new Set<string>()
    for (const item of route.items) {
        const body = unwrap(item.measurementConfig)?.body
        if (body?.deviceType !== 'STD500') continue
        const key = JSON.stringify([body.fulcrumNo, body.direction, body.mode])
        if (slots.has(key))
            return `В маршруте есть повторяющиеся функции. Опора ${body.fulcrumNo}, направление «${directionLabel(body.direction)}», режим «${std500ModeLabel(body.mode)}». Измените параметры одной из функций или удалите дубликат.`
        slots.add(key)
    }
    return ''
}
