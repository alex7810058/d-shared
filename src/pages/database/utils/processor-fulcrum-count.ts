import {z} from 'zod'

import type {readDefectCardRules} from '@/entities/catalog'

import type {DraftItem} from './utils'

const groups = z.array(
    z.object({
        locators: z.array(z.object({logicalFulcrumIndex: z.number().int().min(0).max(39)})),
    }),
)

/** API допускает положительный код карточки как число или десятичную строку. */
export function defectCatalogId(value: unknown) {
    const id = typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : value
    return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : undefined
}

/** Проверяет наличие служебных полей назначения, в том числе у неполной записи. */
export function hasAssignmentMarkers(defect: DraftItem) {
    return ['nativeWorkingDsId', 'processorSourceId', 'processorSourceSha256'].some((key) =>
        Object.hasOwn(defect, key),
    )
}

/** Сверяет назначение с версией правила и считает позиции опор всех ДП, включая отключённые. */
export function processorFulcrumCount(
    card: Awaited<ReturnType<typeof readDefectCardRules>>,
    defect: DraftItem,
    original?: DraftItem,
): number | null {
    if (
        !card.shaParityVerified ||
        card.catalogItemId !== defectCatalogId(defect.diag_state_id) ||
        defect.nativeAssignmentRemoved === true
    )
        return null
    const marked = hasAssignmentMarkers(defect)
    // После смены карточки старый идентификатор нужен серверу только для сверки назначения.
    const replaced = original && defectCatalogId(original.diag_state_id) !== card.catalogItemId
    const rule =
        marked && !replaced
            ? card.rules.find((row) => row.sourceId === defect.processorSourceId)
            : card.rules.length === 1
              ? card.rules[0]
              : undefined
    if (!rule) return null
    if (
        marked &&
        (defect.nativeWorkingDsId !== defect.id ||
            !card.graphSemanticSha256 ||
            !/^[a-f0-9]{64}$/i.test(card.graphSemanticSha256) ||
            typeof defect.processorSourceSha256 !== 'string' ||
            defect.processorSourceSha256.toUpperCase() !== card.graphSemanticSha256.toUpperCase())
    )
        return null
    const parsed = groups.safeParse(rule.associations)
    if (!parsed.success) return null
    const positions = new Set(
        parsed.data.flatMap((group) =>
            group.locators.map((locator) => locator.logicalFulcrumIndex),
        ),
    )
    return [...positions].every((index) => index < positions.size) ? positions.size : null
}
