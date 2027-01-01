import {z} from 'zod'

import type {EditorForm, Std500Mode} from '../../../model/editor-mutation'
import {normalizeRouteFunctionDisplayName} from '../../../model/route-function-display-name'
import type {RouteItem} from '../../../model/types'

/** Возвращает название точки из команды загрузки СТД-500. */
export function std500AnalyzerPointName(mode: unknown): string {
    if (mode === 'Ordinary') return 'Сиг 1000Гц'
    if (mode === 'Rounded') return 'Огиб 12.5кГц'
    return '—'
}

/** Извлекает обоснование формирования функции из сохранённых параметров СТД-500. */
export function std500FunctionComment(body: Record<string, unknown>): string {
    if (typeof body.frequencyComment === 'string') return body.frequencyComment
    if (typeof body.comment === 'string') return body.comment
    const legacy = body.legacyComment
    if (typeof legacy !== 'string') return ''
    const start = legacy.indexOf(';')
    const end = legacy.indexOf('|', start + 1)
    return start < 0 ? '' : legacy.slice(start + 1, end < 0 ? undefined : end)
}

const generatedStd500Tag = /^STD500 F[0-9]+ (Vert|Horz|Axial) (Ordinary|Rounded)$/

const semanticSchema = z.object({
    fulcrumNo: z.int().min(1).max(32767),
    direction: z.enum(['Vert', 'Horz', 'Axial']),
    mode: z.enum(['Ordinary', 'Rounded']),
})

/** Создаёт поля правой формы только для поддерживаемой семантики СТД-500. */
export function editorFormForItem(item: RouteItem | undefined): EditorForm | null {
    if (!item) return null
    const parsed = semanticSchema.safeParse(item.measurementConfig.standard)
    return parsed.success
        ? {
              action: 'edit-function',
              itemId: item.id,
              ...parsed.data,
              displayName: normalizeRouteFunctionDisplayName(
                  item.measurementConfig.standard?.displayName,
              ),
          }
        : null
}

/** Меняет только пользовательское имя функции СТД-500, сохраняя адрес и настройки. */
export function changeStd500ItemName(item: RouteItem, name: string): RouteItem {
    const standard = item.measurementConfig.standard
    const displayName = normalizeRouteFunctionDisplayName(name)
    if (!standard || displayName === normalizeRouteFunctionDisplayName(standard.displayName))
        return item
    const next = {...standard}
    if (displayName === null) delete next.displayName
    else next.displayName = displayName
    return {...item, measurementConfig: {standard: next}}
}

/** Обновляет режим СТД-500 и пересчитывает автоматически сформированное имя. */
export function changeStd500ItemMode(item: RouteItem, mode: Std500Mode): RouteItem {
    const standard = item.measurementConfig.standard
    if (!standard) return item
    const {fulcrumNo, direction} = standard
    const tag = `STD500 F${String(fulcrumNo).padStart(2, '0')} ${direction} ${mode}`
    return {
        ...item,
        tagAddr: item.tagAddr && !generatedStd500Tag.test(item.tagAddr) ? item.tagAddr : tag,
        measurementConfig: {
            standard: {
                ...standard,
                mode,
                ...(standard.legacyModeField == null
                    ? {}
                    : {legacyModeField: mode === 'Rounded' ? 2 : 1}),
            },
        },
    }
}
