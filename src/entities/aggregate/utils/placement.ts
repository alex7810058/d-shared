import type {AggregateItem} from '../model/configuration'
import type {SchemeKind, SchemeRect} from '../model/schemes'

/** Разбирает прежний формат координат Vue в пикселях. */
export function parseSchemePixels(value: unknown): SchemeRect | null {
    if (typeof value !== 'string') return null
    const match =
        /^\(\s*(-?\d+(?:\.\d+)?)(?:px)?\s*,\s*(-?\d+(?:\.\d+)?)(?:px)?\s*\)\s*\(\s*(-?\d+(?:\.\d+)?)(?:px)?\s*,\s*(-?\d+(?:\.\d+)?)(?:px)?\s*\)$/.exec(
            value,
        )
    if (!match) return null
    const [x, y, x2, y2] = match.slice(1).map(Number)
    if (
        x === undefined ||
        y === undefined ||
        x2 === undefined ||
        y2 === undefined ||
        x2 <= x ||
        y2 <= y
    )
        return null
    return {x, y, width: x2 - x, height: y2 - y}
}

/** Разбирает положение прямоугольника в процентах. */
export function parseSchemeRect(value: unknown): SchemeRect | null {
    if (typeof value !== 'string') return null
    const match =
        /^\(\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%\s*\)\s*\(\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%\s*\)$/.exec(
            value,
        )
    if (!match) return null
    const [x, y, x2, y2] = match.slice(1).map(Number)
    if (
        x === undefined ||
        y === undefined ||
        x2 === undefined ||
        y2 === undefined ||
        x2 > 100 ||
        y2 > 100 ||
        x2 <= x ||
        y2 <= y
    )
        return null
    return {x, y, width: x2 - x, height: y2 - y}
}

/** Читает положение пометки и единицы исходных координат. */
export function schemeTextRect(
    item: AggregateItem,
    scheme: SchemeKind,
): {rect: SchemeRect; unit: '%' | 'px'} | null {
    const placement =
        item.placement && typeof item.placement === 'object'
            ? (item.placement as Record<string, unknown>)
            : {}
    const percent = parseSchemeRect(placement[scheme])
    const rect = percent ?? parseSchemePixels(placement[scheme])
    return rect ? {rect, unit: percent ? '%' : 'px'} : null
}

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {}
}

/** Читает сохранённое смещение выноски относительно области опоры. */
export function schemeNoteOffset(item: AggregateItem, scheme: SchemeKind) {
    const offset = record(record(record(item.placement).notes)[scheme])
    return {
        ...(typeof offset.showArrow === 'boolean' ? {showArrow: offset.showArrow} : {}),
        dx: typeof offset.dx === 'number' && Number.isFinite(offset.dx) ? offset.dx : 0,
        dy: typeof offset.dy === 'number' && Number.isFinite(offset.dy) ? offset.dy : 0,
    }
}
