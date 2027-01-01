import {z} from 'zod'

import {aggregateItemSchema, canonicalBlock} from '@/entities/aggregate'

const blocks = z.array(aggregateItemSchema)

/** Сопоставляет параметры блоков источника и копии независимо от формата ответа API. */
export function transferredBlocks(value: unknown) {
    return blocks.parse(typeof value === 'string' ? JSON.parse(value) : value).map(canonicalBlock)
}

function normalize(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(normalize)
    if (value && typeof value === 'object')
        return Object.fromEntries(
            Object.entries(value)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, item]) => [key, normalize(item)]),
        )
    return value
}

/** Сравнивает конфигурации без зависимости от порядка ключей объектов. */
export function sameConfiguration(a: unknown, b: unknown) {
    return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b))
}
