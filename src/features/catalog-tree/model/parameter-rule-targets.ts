import {z} from 'zod'

import {
    diagnosticParameterFacets,
    diagnosticTargetNames,
    parameterRuntimeId,
    type CatalogItem,
} from '@/entities/catalog'

const locator = z.object({referenceParameterId: z.int().positive()})
const rule = z.object({
    targetClassId: z.int(),
    associations: z.array(z.object({locators: z.array(locator)})),
})
const graph = z.object({states: z.array(rule)})

/** Собирает классы целей всех сохранённых правил по расчётному идентификатору ДП. */
export function parseParameterRuleTargets(data: unknown) {
    const {graphJson} = z.object({graphJson: z.string()}).parse(data)
    const {states} = graph.parse(JSON.parse(graphJson))
    const targets = new Map<number, Set<string>>()
    for (const {targetClassId, associations} of states) {
        const label = diagnosticTargetNames.get(String(targetClassId))
        if (!label) continue
        for (const {locators} of associations) {
            for (const {referenceParameterId: id} of locators) {
                const labels = targets.get(id) ?? new Set<string>()
                labels.add(label)
                targets.set(id, labels)
            }
        }
    }
    return targets
}

/** Сохраняет собственную цель и добавляет цели правил только для однозначных ссылок. */
export function parameterFilterFacets(
    items: readonly CatalogItem[],
    rules?: ReadonlyMap<number, ReadonlySet<string>>,
) {
    const facets = new Map<number, {type: string; targets: Set<string>}>()
    const byRuntimeId = new Map<number, Set<string> | null>()
    for (const item of items) {
        const {type, target} = diagnosticParameterFacets(item.details)
        const targets = new Set(target ? [target] : [])
        facets.set(item.id, {type, targets})
        const id = parameterRuntimeId(item)
        if (id !== undefined) byRuntimeId.set(id, byRuntimeId.has(id) ? null : targets)
    }
    for (const [id, labels] of rules ?? []) {
        const targets = byRuntimeId.get(id)
        if (!targets) continue
        for (const label of labels) targets.add(label)
    }
    return facets
}
