import {bearingKindFromDetails, type BearingKind} from '@/features/bearing-editor'
import type {CatalogNode} from '@/features/catalog-tree'

/** Показывает модели выбранного класса и отбирает их по маркировке. */
export function filterBearingFirms(firms: CatalogNode[], kind: BearingKind, query: string) {
    return firms.flatMap((firm) => {
        const firmMatches = firm.name.toLocaleLowerCase('ru').includes(query)
        const children = firm.children.filter(
            (node) =>
                bearingKindFromDetails(node.item?.details ?? null) === kind &&
                (firmMatches || node.name.toLocaleLowerCase('ru').includes(query)),
        )
        return firmMatches || children.length ? [{...firm, children}] : []
    })
}

/** Фильтрует записи по названию, сохраняя путь до найденных узлов. */
export function filterCatalogNodes(nodes: CatalogNode[], query: string): CatalogNode[] {
    return nodes.flatMap((node) => {
        if (node.name.toLocaleLowerCase('ru').includes(query)) return [node]
        const children = filterCatalogNodes(node.children, query)
        return children.length ? [{...node, children}] : []
    })
}

/** Собирает группы, которые должны раскрыться на время поиска. */
export function catalogBranchIds(nodes: CatalogNode[]): string[] {
    return nodes.flatMap((node) =>
        node.children.length ? [node.id, ...catalogBranchIds(node.children)] : [],
    )
}
