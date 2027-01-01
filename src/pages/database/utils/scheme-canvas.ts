import {schemeTextRect} from '@/entities/aggregate'

import type {SchemeKind, SchemeRect} from '../model/schemes'
import type {DraftItem} from './utils'

export {schemeTextRect} from '@/entities/aggregate'

/** Отображает старые пиксельные координаты относительно исходного изображения. */
export function schemeCanvasPosition(
    item: DraftItem,
    scheme: SchemeKind,
    imageSize?: {width: number; height: number},
) {
    if (!imageSize) return schemeTextRect(item, scheme)
    const rect = schemePercentRect(item, scheme, imageSize)
    return rect && {rect, unit: '%' as const}
}

/** Преобразует исходные координаты пометки в проценты размеров схемы. */
export function schemePercentRect(
    item: DraftItem,
    scheme: SchemeKind,
    bounds: {width: number; height: number},
): SchemeRect | null {
    const position = schemeTextRect(item, scheme)
    if (!position) return null
    const {rect, unit} = position
    return unit === '%'
        ? rect
        : {
              x: (rect.x / bounds.width) * 100,
              y: (rect.y / bounds.height) * 100,
              width: (rect.width / bounds.width) * 100,
              height: (rect.height / bounds.height) * 100,
          }
}

/** Ограничивает перемещение или изменение размера границами схемы. */
export function changeSchemeRect(
    initial: SchemeRect,
    dx: number,
    dy: number,
    resize: boolean | 'tl' | 'tr' | 'bl' | 'br',
): SchemeRect {
    const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
    if (typeof resize === 'string') {
        const left = resize.endsWith('l')
        const top = resize.startsWith('t')
        const x = left ? clamp(initial.x + dx, 0, initial.x + initial.width - 2) : initial.x
        const y = top ? clamp(initial.y + dy, 0, initial.y + initial.height - 2) : initial.y
        const right = left
            ? initial.x + initial.width
            : clamp(initial.x + initial.width + dx, initial.x + 2, 100)
        const bottom = top
            ? initial.y + initial.height
            : clamp(initial.y + initial.height + dy, initial.y + 2, 100)
        return {x, y, width: right - x, height: bottom - y}
    }
    return resize
        ? {
              ...initial,
              width: clamp(initial.width + dx, 2, 100 - initial.x),
              height: clamp(initial.height + dy, 2, 100 - initial.y),
          }
        : {
              ...initial,
              x: clamp(initial.x + dx, 0, 100 - initial.width),
              y: clamp(initial.y + dy, 0, 100 - initial.height),
          }
}
