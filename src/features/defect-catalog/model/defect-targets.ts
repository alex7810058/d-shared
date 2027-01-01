import {diagnosticParameterTargets, type CatalogCategory} from '@/entities/catalog'

/** Сопоставляет тип цели с единственной активной категорией текущего набора по пути из API. */
export function defectTargets(categories: CatalogCategory[], paths: Record<string, string>) {
    const byId = new Map(categories.map((row) => [row.id, row]))
    const matches = new Map<string, number[]>()
    for (const category of categories) {
        const names = [category.name]
        let current = category
        while (current.parent_id !== null && names.length < 16) {
            const parent = byId.get(current.parent_id)
            if (!parent || parent.catalog_id !== category.catalog_id) break
            names.unshift(parent.name)
            current = parent
        }
        if (current.parent_id !== null || names.length >= 16) continue
        const path = names.join('/')
        matches.set(path, [...(matches.get(path) ?? []), category.id])
    }
    return diagnosticParameterTargets.flatMap(({targetClassId, label}) => {
        const path = paths[targetClassId]
        const ids = path && matches.get(path)
        if (!ids || ids.length !== 1) return []
        return [{targetClassId, categoryId: ids[0]!, label}]
    })
}
