import {useQueryClient} from '@tanstack/react-query'
import {useRef} from 'react'

import {queryKeys} from '@/shared/api'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {assignmentGraphVersion} from '../api/assignment-cards'
import {processorSnapshot} from '../api/processor-fulcrums'
import {sameConfiguration} from '../utils/configuration'

/** Запоминает версию при выборе первой карточки, если в агрегате ещё нет подтверждённого ДС. */
export function useAssignmentVersion(
    original: AggregateDraft,
    recovered?: Promise<string | undefined>,
) {
    const client = useQueryClient()
    const selected = useRef(recovered)
    const capture = (catalogItemId: number | undefined, version?: string) => {
        if (assignmentGraphVersion(original)) return
        if (version) {
            selected.current = selected.current
                ? selected.current.then((previous) => previous ?? version)
                : Promise.resolve(version)
            return
        }
        if (!catalogItemId) return
        // Если прежней карточки уже нет в справочнике, версию даст выбранная замена.
        const read = () =>
            processorSnapshot(client, catalogItemId)
                .then((card) => (card.shaParityVerified ? assignmentGraphVersion(card) : undefined))
                .catch(() => undefined)
        selected.current = selected.current
            ? selected.current.then((version) => version ?? read())
            : read()
    }
    return {
        selected,
        capture,
        refreshOnRefusal: (failure: Error) => {
            const cause = failure.cause
            if (
                !(cause instanceof Error) ||
                !/\bASSIGNMENT_(GRAPH_STALE|RULE_UNVERIFIED|PROCESSOR_CONFLICT)\b/.test(
                    cause.message,
                )
            )
                return
            // Обновляем варианты выбора, сохраняя исходную версию и порядок опор в черновике.
            void client.invalidateQueries({queryKey: queryKeys.catalogs.itemLists})
            void client.invalidateQueries({
                queryKey: queryKeys.catalogs.referenceDefectCards,
                refetchType: 'none',
            })
            void client.refetchQueries({queryKey: queryKeys.catalogs.processorChoices})
        },
        reset: () => {
            selected.current = undefined
        },
        prepare: async (draft: AggregateDraft) => {
            if (
                !selected.current ||
                sameConfiguration(original.possible_defects, draft.possible_defects)
            )
                return draft
            const graphSemanticSha256 = await selected.current
            return graphSemanticSha256 ? {...draft, graphSemanticSha256} : draft
        },
    }
}
