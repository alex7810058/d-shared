import type {CatalogNode} from '@/features/catalog-tree'

/** Читает объект свойств из справочной записи или ответа API. */
export function detailRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {}
}

/** Преобразует сохранённое значение в текст, включая ноль. */
export function detailText(value: unknown): string {
    if (typeof value === 'string') return value.trim() ? value : ''
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    return ''
}

/** Собирает плоскую карту id → исходный узел для обработки кликов. */
export function collectNodes(
    nodes: CatalogNode[],
    map = new Map<string, CatalogNode>(),
): Map<string, CatalogNode> {
    for (const node of nodes) {
        map.set(node.id, node)
        if (node.children.length) collectNodes(node.children, map)
    }
    return map
}
