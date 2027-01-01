import {etalonApi, type EtalonCard} from '@/entities/etalon'

import {sameConfiguration} from '../utils/configuration'
import {independentStates} from '../utils/defect-fulcrums'
import {nestedItems} from '../utils/nested-elements'
import type {DraftItem} from '../utils/utils'
import type {AggregateDraft} from './aggregate-draft-api'
import {assignmentGraphVersion, transferredAssignments} from './assignment-cards'
import {AggregateConflictError} from './save-errors'

/** Учитывает подтверждённые сервером изменения версий ДС без карточки при сверке состава. */
export function expectedStandardDraft(draft: AggregateDraft, accepted: EtalonCard) {
    if (!accepted.independentVersionChanges) return draft
    const items = transferredAssignments(
        independentStates(draft),
        accepted.independentVersionChanges,
        true,
    )
    return {...draft, diagnosticStatesForCheck: {contractVersion: 1, items}}
}

/** Сверяет один снимок эталона с двумя ответами о совместимости правил.
 * Возвращает только переходы для исходных назначений. Состав черновика не меняет. */
export async function refreshStandardVersions(standard: EtalonCard) {
    const latest = await etalonApi.get(standard.etalonId)
    if (
        latest.revision !== standard.revision ||
        !sameConfiguration(latest.snapshot, standard.snapshot)
    )
        throw new AggregateConflictError('Эталон изменился в другом окне.')

    const cards = nestedItems(standard.snapshot.defects)
    const before = nestedItems(transferredAssignments(cards, standard.assignmentVersionChanges))
    const current = nestedItems(transferredAssignments(cards, latest.assignmentVersionChanges))
    // Даже при удалении последнего назначения версия относится к исходному набору.
    const version = assignmentGraphVersion({possible_defects: current})
    const updates = new Map<string, DraftItem>()
    for (const [i, row] of current.entries()) {
        const prior = before[i]
        if (
            prior &&
            version &&
            row.processorSourceSha256 !== prior.processorSourceSha256 &&
            row.processorSourceSha256 !== cards[i]?.processorSourceSha256
        )
            updates.set(row.id, prior)
    }
    const originals = new Map(before.map((row) => [row.id, row]))
    const refresh = (row: DraftItem) => {
        const original = originals.get(row.id)
        // Переход доказан только для прежних назначений. Новый выбор мог
        // измениться во втором окне уже после открытия списка правил.
        if (
            row.id !== '__fp__' &&
            (!original ||
                row.selectedProcessorSourceId != null ||
                row.diag_state_id !== original.diag_state_id ||
                row.processorSourceId !== original.processorSourceId)
        )
            throw new AggregateConflictError('Справочник изменился. Проверьте выбранное правило.')
        const prior = updates.get(row.id)
        if (
            !prior ||
            row.nativeWorkingDsId !== row.id ||
            prior.processorSourceId !== row.processorSourceId ||
            prior.processorSourceSha256 !== row.processorSourceSha256
        )
            return row
        return {...row, processorSourceSha256: version}
    }
    return {refresh, version: updates.size ? version : undefined}
}
