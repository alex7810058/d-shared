import type {CatalogItem} from '@/entities/catalog'
import type {CatalogNode} from '@/features/catalog-tree'

/** Обновляет целевую работу в загруженном списке или добавляет сохранённую запись. */
export function mergeSavedRepairWork(
    items: CatalogItem[] | undefined,
    saved: CatalogItem,
    nameOnly: boolean,
) {
    if (!items) return undefined
    const index = items.findIndex(
        (row) => row.id === saved.id && row.catalog_id === saved.catalog_id,
    )
    if (index === -1) return [...items, saved]
    return items.map((row, position) => {
        if (position !== index) return row
        return nameOnly ? {...row, name: saved.name} : saved
    })
}

/** Выбирает следующего соседа, предыдущего или ближайшего оставшегося родителя. */
export function nextRepairWork(nodes: CatalogNode[], code: string): CatalogNode | null {
    // Удаление в Legacy охватывает также соседей с тем же текстовым префиксом.
    function remains(node: CatalogNode): boolean {
        return !node.id.startsWith(code) && (!!node.item || node.children.some(remains))
    }
    const index = nodes.findIndex((node) => node.id === code || code.startsWith(node.id + '.'))
    const current = nodes[index]
    if (!current || !code) return null
    if (current.id !== code) {
        const child = nextRepairWork(current.children, code)
        if (child) return child
        if (current.item) return current
    }
    return (
        nodes.slice(index + 1).find(remains) ??
        nodes.slice(0, index).reverse().find(remains) ??
        null
    )
}
