import type {CatalogItemBase} from '@/entities/catalog'
import {bearingTypeOptions} from '@/features/bearing-editor'
import type {CatalogNode} from '@/features/catalog-tree'

import {detailRecord} from '../utils/utils'

function bearingModels(nodes: CatalogNode[]): CatalogNode[] {
    return nodes.flatMap((node) => {
        if (node.kind === 'folder') return bearingModels(node.children)
        return Object.keys(detailRecord(node.item?.details)).length ? [node] : []
    })
}

/** Показывает модели сразу под фирмой, включая модели из вложенных категорий. */
export function bearingDisplayTree(firms: CatalogNode[]): CatalogNode[] {
    return firms.map((firm) => {
        const children = bearingModels(firm.children).sort(
            (a, b) =>
                (a.item?.order_index ?? 0) - (b.item?.order_index ?? 0) ||
                a.name.localeCompare(b.name, 'ru'),
        )
        return {...firm, children, itemCount: children.length}
    })
}

/** Возвращает виды фирмы, включая виды в исторических категориях и без моделей. */
export function bearingFirmTypes(firm: CatalogNode, items: CatalogItemBase[] | undefined) {
    const types = new Map(
        bearingTypeOptions(items, firm.bearingCategoryId).map(({id, name}) => [id, {id, name}]),
    )

    function collect(nodes: CatalogNode[]) {
        for (const node of nodes) {
            if (node.bearingTypeId !== undefined) {
                types.set(node.bearingTypeId, {id: node.bearingTypeId, name: node.name})
            } else if (node.kind === 'folder') {
                collect(node.children)
            }
        }
    }

    collect(firm.children)
    return [...types.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

/** Возвращает путь от корня дерева до выбранной записи. */
export function catalogNodePath(nodes: CatalogNode[], selectedId: string | null): CatalogNode[] {
    if (selectedId === null) return []
    for (const node of nodes) {
        if (node.id === selectedId) return [node]
        const path = catalogNodePath(node.children, selectedId)
        if (path.length) return [node, ...path]
    }
    return []
}
