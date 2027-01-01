import type {CatalogCategory, CatalogItem, CatalogItemBase} from '@/entities/catalog'

import type {BuildTreeResult, CatalogNode} from './types'

type NamedOrdered = {id: number; name: string; order_index: number}

function toNode<T extends NamedOrdered>(
    record: T,
    kind: 'folder' | 'item',
    item: CatalogItem | CatalogItemBase | null,
): CatalogNode {
    return {
        id: String(record.id),
        name: record.name,
        kind,
        children: [],
        item,
        itemCount: kind === 'item' ? 1 : 0,
    }
}

function sortByOrderAndName<T extends NamedOrdered>(items: T[]): T[] {
    return [...items].sort(
        (a, b) => a.order_index - b.order_index || a.name.localeCompare(b.name, 'ru'),
    )
}

/** Отличает ID категории подшипников от ID модели в адресе страницы. */
export function bearingFolderNodeId(id: number): string {
    return `bearing-folder:${id}`
}

/** Строит дерево по категориям и учитывает прежние связи моделей через details.type_id. */
export function buildBearingTree(
    categories: CatalogCategory[],
    items: CatalogItemBase[],
): BuildTreeResult & {hiddenItemIds: ReadonlySet<number>} {
    const activeCategories = sortByOrderAndName(
        categories.filter((category) => !category.deleted_at),
    )
    const activeItems = sortByOrderAndName(items.filter((item) => !item.deleted_at))
    const categoryById = new Map(categories.map((category) => [category.id, category]))
    const categoryNodes = new Map<number, CatalogNode>()
    const roots: CatalogNode[] = []
    const hiddenItemIds = new Set<number>()
    let partial = false

    function findFirmId(
        parentId: number | null,
        includeDeleted = false,
    ): number | null | undefined {
        const seen = new Set<number>()
        while (parentId !== null && !seen.has(parentId)) {
            seen.add(parentId)
            const category = categoryById.get(parentId)
            if (!category) return undefined
            if (category.deleted_at && !includeDeleted) return null
            if (!category.parent_id) return category.id
            parentId = category.parent_id
        }
    }

    for (const category of activeCategories) {
        const node = {
            ...toNode(category, 'folder', null),
            id: bearingFolderNodeId(category.id),
            bearingCategoryId: category.id,
        }
        if (!category.parent_id) {
            roots.push(node)
        } else {
            const firmId = findFirmId(category.parent_id)
            if (firmId == null) {
                if (firmId === undefined) partial = true
                continue
            }
        }
        categoryNodes.set(category.id, node)
    }
    for (const category of activeCategories) {
        const node = categoryNodes.get(category.id)
        if (node && category.parent_id) categoryNodes.get(category.parent_id)?.children.push(node)
    }

    function typeIdOf(item: CatalogItemBase): number | undefined {
        const details = item.details
        if (!details || typeof details !== 'object' || Array.isArray(details)) return undefined
        const raw = details.type_id
        if (typeof raw !== 'number' && typeof raw !== 'string') return undefined
        const id = Number(raw)
        return Number.isSafeInteger(id) && id > 0 ? id : undefined
    }

    const referencedTypes = new Set(activeItems.map(typeIdOf))
    const itemParents = new Set(
        activeItems
            .map((item) => item.parent_id)
            .filter((id) => id !== null && !categoryById.has(id)),
    )
    const isType = (item: CatalogItemBase) =>
        item.details === null &&
        (referencedTypes.has(item.id) ||
            itemParents.has(item.id) ||
            item.ciid?.startsWith(`${item.catalog_id}_`))
    const hiddenTypes = new Map<number, number>()
    for (const item of items) {
        if (isType(item) && (item.deleted_at || findFirmId(item.parent_id) === null)) {
            const firmId = findFirmId(item.parent_id, true)
            if (firmId != null) hiddenTypes.set(item.id, firmId)
        }
    }
    const typeNodes = new Map<number, {firmId: number; node: CatalogNode}>()
    for (const item of activeItems) {
        if (item.parent_id === null || !isType(item)) continue
        const parent = categoryNodes.get(item.parent_id)
        const firmId = findFirmId(item.parent_id)
        if (!parent || firmId == null) continue

        const node = {
            ...toNode(item, 'folder', null),
            id: `bearing-type:${item.id}`,
            bearingTypeId: item.id,
            bearingParentCategoryId: item.parent_id,
        }
        parent.children.push(node)
        typeNodes.set(item.id, {firmId, node})
    }
    for (const item of activeItems) {
        if (typeNodes.has(item.id)) continue
        const parent = item.parent_id === null ? undefined : categoryNodes.get(item.parent_id)
        const parentType =
            parent || item.parent_id === null ? undefined : typeNodes.get(item.parent_id)
        const categoryFirmId = findFirmId(item.parent_id)
        const typeId = typeIdOf(item)
        if (
            categoryFirmId === null ||
            (typeId !== undefined &&
                categoryFirmId !== undefined &&
                hiddenTypes.get(typeId) === categoryFirmId) ||
            (!parent && item.parent_id !== null && hiddenTypes.has(item.parent_id))
        ) {
            hiddenItemIds.add(item.id)
            continue
        }
        const firmId = categoryFirmId ?? parentType?.firmId
        const type = typeId === undefined ? parentType : typeNodes.get(typeId)
        const destination = type && type.firmId === firmId ? type.node : parent
        if (!destination) {
            partial = true
            continue
        }
        destination.children.push(toNode(item, 'item', item))
    }

    function countModels(node: CatalogNode): number {
        if (node.kind === 'folder')
            node.itemCount = node.children.reduce((total, child) => total + countModels(child), 0)
        return node.itemCount
    }
    roots.forEach(countModels)
    return {nodes: roots, partial, hiddenItemIds}
}

/** Одинаковый номер у нескольких рекомендаций требует отдельного ключа для каждой строки. */
export function repairNodeId(item: Pick<CatalogItem, 'ciid' | 'id'>, items: CatalogItem[]) {
    const code = item.ciid ?? ''
    return items.some((row) => !row.deleted_at && row.ciid === code && row.id < item.id)
        ? code + '#' + item.id
        : code
}

/**
 * Строит дерево ремонтных работ по dotted ciid (1.4.1.1.1).
 * Промежуточные узлы без собственной записи создаются как пустые папки.
 * Записи без ciid отбрасываются — без него нельзя восстановить путь.
 */
export function buildRepairWorksTree(
    categories: CatalogCategory[],
    items: CatalogItem[],
): BuildTreeResult {
    const entries = [...categories, ...items].filter(
        (e) => !e.deleted_at && typeof e.ciid === 'string' && e.ciid.trim() !== '',
    )

    if (entries.length === 0) return {nodes: [], partial: false}

    const allCiids = new Set(entries.map((e) => e.ciid!))
    const nodeByCiid = new Map<string, CatalogNode>()

    function getOrCreate(ciid: string): CatalogNode {
        const existing = nodeByCiid.get(ciid)
        if (existing) return existing
        const segments = ciid.split('.')
        const node: CatalogNode = {
            id: ciid,
            name: segments[segments.length - 1] ?? ciid,
            kind: 'folder',
            children: [],
            item: null,
            itemCount: 0,
        }
        nodeByCiid.set(ciid, node)
        return node
    }

    function hasChildPrefix(ciid: string): boolean {
        for (const other of allCiids) {
            if (other !== ciid && other.startsWith(ciid + '.')) return true
        }
        return false
    }

    // Создаём узлы из реальных записей, подменяя имя и тип.
    for (const entry of entries) {
        const ciid = entry.ciid!
        const isItem = 'details' in entry && 'catalog_category_id' in entry
        const id = isItem ? repairNodeId(entry, items) : ciid
        const node = getOrCreate(id)
        // Дочерние коды показываем один раз у первой работы с данным кодом.
        const isLeaf = id !== ciid || !hasChildPrefix(ciid)
        node.name = entry.name
        node.kind = isLeaf && isItem ? 'item' : 'folder'
        node.item = isItem ? (entry as CatalogItem) : null
    }

    // Достраиваем промежуточные префиксы.
    for (const entry of entries) {
        const segments = entry.ciid!.split('.')
        for (let i = 1; i < segments.length; i += 1) {
            getOrCreate(segments.slice(0, i).join('.'))
        }
    }

    // Связываем родителей и детей.
    const roots: CatalogNode[] = []
    for (const [ciid, node] of nodeByCiid) {
        const segments = ciid.split('.')
        if (segments.length === 1) {
            roots.push(node)
            continue
        }
        const parentCiid = segments.slice(0, -1).join('.')
        const parent = nodeByCiid.get(parentCiid)
        if (parent) parent.children.push(node)
        else roots.push(node)
    }

    recomputeCounts(roots)
    return {nodes: sortCiidTree(roots), partial: false}
}

/**
 * Строит плоский список диагностических параметров (без иерархии,
 * как и в Vue). Каждый элемент — корневой узел-лист.
 */
export function buildDiagnosticParamsTree(items: CatalogItem[]): BuildTreeResult {
    const active = sortByOrderAndName(items.filter((i) => !i.deleted_at))
    return {nodes: active.map((item) => toNode(item, 'item', item)), partial: false}
}

function recomputeCounts(nodes: CatalogNode[]): number {
    let total = 0
    for (const node of nodes) {
        if (node.kind === 'item') {
            node.itemCount = 1
            total += 1
            continue
        }
        node.itemCount = recomputeCounts(node.children)
        total += node.itemCount
    }
    return total
}

function sortCiidTree(nodes: CatalogNode[]): CatalogNode[] {
    return [...nodes]
        .sort((a, b) => {
            const aSeg = (a.item?.ciid ?? a.id).split('.').pop() ?? a.id
            const bSeg = (b.item?.ciid ?? b.id).split('.').pop() ?? b.id
            const aNum = Number(aSeg)
            const bNum = Number(bSeg)
            if (Number.isFinite(aNum) && Number.isFinite(bNum)) return aNum - bNum
            return aSeg.localeCompare(bSeg, undefined, {numeric: true})
        })
        .map((node) => ({...node, children: sortCiidTree(node.children)}))
}
