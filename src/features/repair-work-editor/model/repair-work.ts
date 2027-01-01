import {z} from 'zod'

import type {CatalogCategory, CatalogItem} from '@/entities/catalog'

export const repairWorkCode = z.string().regex(/^\d+(?:\.\d+)*$/)

export type RepairWorkCreation = {root: CatalogCategory; works: CatalogItem[]}

export type RepairWorkEntry = {item: CatalogItem} | RepairWorkCreation

/** Для переименования допускает исходный код, даже если его формат устарел. */
export function repairWorkSchema(entry: RepairWorkEntry) {
    const originalCode = 'item' in entry ? (entry.item.ciid ?? '').trim() : undefined
    return z
        .object({
            strength: z.enum(['Всегда', 'Средний', 'Сильный']).optional(),
            name: z.string().trim().min(1, 'Введите название ремонтной работы'),
            code: z
                .string()
                .trim()
                .refine((code) => code === originalCode || repairWorkCode.safeParse(code).success, {
                    error: 'Введите код из цифр. Для дочерней работы укажите код через точку',
                    abort: true,
                }),
        })
        .refine(
            (draft) =>
                'item' in entry ||
                !entry.works.some(
                    (row) =>
                        row.ciid === draft.code && repairWorkName(row) === repairWorkText(draft),
                ),
            {error: 'Запись с таким кодом и названием уже есть', path: ['name']},
        )
}

export type RepairWorkDraft = z.infer<ReturnType<typeof repairWorkSchema>>

/** Отделяет код от названия, если справочная запись хранит их в одной строке. */
export function repairWorkName(item: CatalogItem): string {
    if (!item.ciid) return item.name
    const code = item.ciid.endsWith('.') ? item.ciid : item.ciid + '.'
    const prefix = item.name.startsWith(item.ciid + '. ') ? item.ciid + '.' : code
    return item.name.startsWith(prefix) ? item.name.slice(prefix.length).trimStart() : item.name
}

/** Сохраняет исходный способ хранения кода в названии и переносы строк. */
export function repairWorkSavedName(item: CatalogItem, name: string): string {
    const prefix = item.name.slice(0, item.name.length - repairWorkName(item).length)
    return prefix + name.trim()
}

/** Ранее признак силы хранили первым словом текста рекомендации. */
export function repairWorkValues(item?: CatalogItem | null): RepairWorkDraft {
    const name = item ? repairWorkName(item) : ''
    const prefix = /^(сильный|средний)\s+(?=\S)/iu.exec(name)
    return {
        code: item?.ciid ?? '',
        strength: !prefix
            ? 'Всегда'
            : prefix[1]!.toLowerCase() === 'сильный'
              ? 'Сильный'
              : 'Средний',
        name: prefix ? name.slice(prefix[0].length) : name,
    }
}

/** Записывает признак силы в совместимом с ДИЭС формате. */
export function repairWorkText({strength, name}: {strength?: string; name: string}) {
    return strength && strength !== 'Всегда' ? strength + ' ' + name.trim() : name.trim()
}
