import type {QueryClient} from '@tanstack/react-query'

import {readDefectCardRules} from '@/entities/catalog'
import type {EtalonCard} from '@/entities/etalon'
import {queryKeys} from '@/shared/api'

import {defectFulcrumIds} from '../utils/defect-fulcrums'
import {
    defectCatalogId,
    hasAssignmentMarkers,
    processorFulcrumCount,
} from '../utils/processor-fulcrum-count'
import {textValue, type DraftItem} from '../utils/utils'
import {processorChoicesQuery, type ProcessorGraph} from './processor-choices'
import {isAggregateSessionError} from './save-errors'
import {refreshStandardVersions} from './standard-versions'

const unverifiedRuleWarning = 'Не удалось проверить количество опор.'
const pluralRules = new Intl.PluralRules('ru')

/** Загружает один снимок правила для проверки числа опор и фиксации версии справочника. */
export function processorSnapshot(client: QueryClient, catalogItemId: number, version?: string) {
    const queryKey = queryKeys.catalogs.referenceDefectCardRules(catalogItemId)
    const cached = client.getQueryData<Awaited<ReturnType<typeof readDefectCardRules>>>(queryKey)
    return client.fetchQuery({
        queryKey,
        ...(version && cached?.graphSemanticSha256?.toUpperCase() !== version && {staleTime: 0}),
        queryFn: () => readDefectCardRules(catalogItemId),
        retry: false,
    })
}

/** Сверяет назначенные опоры с подтверждённым правилом для карточки справочника. */
export async function processorFulcrumWarning(
    client: QueryClient,
    defect: DraftItem,
    {
        nameUnverified = false,
        original,
        standard,
    }: {
        nameUnverified?: boolean
        original?: DraftItem
        standard?: EtalonCard
    } = {},
): Promise<string | undefined> {
    const catalogItemId = defectCatalogId(defect.diag_state_id)
    const name = textValue(defect.name)
    const label = name ? `«${name}»` : defect.id
    const unverified = nameUnverified ? `${label}: ${unverifiedRuleWarning}` : unverifiedRuleWarning
    if (defect.nativeAssignmentRemoved === true)
        return hasAssignmentMarkers(defect) ? unverified : undefined
    const sourceId = defectCatalogId(defect.selectedProcessorSourceId ?? defect.processorSourceId)
    // У агрегата API обновляет назначения при добавлении правила. После
    // открытия версия в ответе агрегата может быть новее кэша справочника.
    const savedVersion = standard ? defect.processorSourceSha256 : original?.processorSourceSha256
    const expectedVersion =
        typeof savedVersion === 'string' ? savedVersion.toUpperCase() : undefined
    const confirmed = async (version?: string) => {
        if (standard && expectedVersion && version && expectedVersion !== version.toUpperCase())
            return (await refreshStandardVersions(standard)).refresh(defect)
        return defect
    }
    let required: number | null
    try {
        if (sourceId && (!catalogItemId || defect.selectedProcessorSourceId !== undefined)) {
            const cached = client.getQueryData<ProcessorGraph>(processorChoicesQuery.queryKey)
            const graph = await client.fetchQuery({
                ...processorChoicesQuery,
                ...(expectedVersion &&
                    cached?.semanticSha256.toUpperCase() !== expectedVersion && {staleTime: 0}),
            })
            const checked = await confirmed(graph.semanticSha256)
            const rule = graph.states.find((row) => row.sourceId === sourceId)
            if (
                !rule?.logicalFulcrumsValid ||
                (catalogItemId &&
                    !graph.cardRules.some(
                        (entry) =>
                            entry.catalogItemId === catalogItemId &&
                            entry.sourceIds.includes(sourceId),
                    )) ||
                (hasAssignmentMarkers(defect) &&
                    (defect.nativeWorkingDsId !== defect.id ||
                        String(checked.processorSourceSha256).toUpperCase() !==
                            graph.semanticSha256.toUpperCase()))
            )
                return unverified
            required = rule.requiredFulcrumCount
        } else {
            if (!catalogItemId) return unverified
            const card = await processorSnapshot(client, catalogItemId, expectedVersion)
            required = processorFulcrumCount(
                card,
                await confirmed(card.graphSemanticSha256),
                original,
            )
        }
    } catch (error) {
        if (isAggregateSessionError(error)) throw error
        return unverified
    }
    if (required === null) return unverified

    const actual = defectFulcrumIds(defect).length
    if (required === actual) return

    const form = pluralRules.select(required)
    const expected =
        form === 'one'
            ? `нужна ${required} опора`
            : `нужно ${required} ${form === 'few' ? 'опоры' : 'опор'}`
    return `Для дефекта ${label} ${expected}, выбрано ${actual}.`
}
