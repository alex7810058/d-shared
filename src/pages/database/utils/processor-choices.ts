import type {Catalog, CatalogCategory, CatalogItem} from '@/entities/catalog'
import {defectTargets} from '@/features/defect-catalog'

import type {ProcessorGraph} from '../api/processor-choices'

export type ProcessorChoice = {
    key: string
    name: string
    label: string
    catalogItemId: number | undefined
    sourceId: number | undefined
    categoryId: number | null
    additional: boolean
    available: boolean
    version: string
}

/** Сохраняет порядок карточек и их правил. Непривязанные правила имеют только собственный ID. */
export function processorChoices(
    graph: ProcessorGraph,
    items: CatalogItem[],
    catalogs: Catalog[],
    categories: CatalogCategory[],
) {
    const rules = new Map(graph.states.map((rule) => [rule.sourceId, rule]))
    const bound = new Set(graph.cardRules.flatMap((entry) => entry.sourceIds))
    const byItem = new Map(graph.cardRules.map((entry) => [entry.catalogItemId, entry.sourceIds]))
    const types = new Map(
        catalogs
            .filter((c) => c.type === 'diag_state')
            .map((c) => [c.id, c.cid?.endsWith('_DS_EXTRA') === true]),
    )
    const targets = (additional: boolean) =>
        new Map(
            defectTargets(
                categories.filter((c) => !c.deleted_at && types.get(c.catalog_id) === additional),
                graph.targetCategoryPaths,
            ).map((t) => [t.targetClassId, t.categoryId]),
        )
    const main = targets(false),
        extra = targets(true)
    const result: ProcessorChoice[] = []
    function append(card?: CatalogItem, sourceId?: number) {
        const rule = sourceId === undefined ? undefined : rules.get(sourceId)
        const additional = card ? types.get(card.catalog_id) === true : rule?.alternative === true
        const categoryId =
            card?.parent_id ??
            card?.catalog_category_id ??
            (rule ? (additional ? extra : main).get(rule.targetClassId) : undefined) ??
            null
        const name = rule?.name ?? card?.name ?? ''
        const elements = rule?.parameterTargets.map((i) => i + 1) ?? []
        const label = [
            card && card.name !== name ? card.name : undefined,
            name,
            card ? 'карточка №' + card.id : undefined,
            rule ? 'правило №' + rule.sourceId : 'без правила',
            elements.length
                ? (elements.length === 1 ? 'элемент ' : 'элементы ') + elements.join(', ')
                : undefined,
            rule?.disabled ? 'отключено' : undefined,
            rule && !rule.logicalFulcrumsValid ? 'опоры не определены' : undefined,
        ]
            .filter(Boolean)
            .join(' · ')
        result.push({
            key: `${card?.id ?? ''}:${sourceId ?? ''}`,
            name,
            label,
            catalogItemId: card?.id,
            sourceId,
            categoryId,
            additional,
            available:
                !!rule?.logicalFulcrumsValid &&
                !rule.disabled &&
                rule.requiredFulcrumCount !== null,
            version: graph.semanticSha256,
        })
    }
    for (const card of items.toSorted((a, b) => a.order_index - b.order_index)) {
        const ids = byItem.get(card.id)
        if (!ids?.length) append(card)
        for (const id of ids ?? []) append(card, id)
    }
    for (const rule of graph.states) if (!bound.has(rule.sourceId)) append(undefined, rule.sourceId)
    return result
}
