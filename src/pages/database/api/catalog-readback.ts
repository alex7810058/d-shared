import {bearingFulcrumId, nestedItems} from '@/entities/aggregate'

import {sameConfiguration} from '../utils/configuration'
import {defectFulcrumIds} from '../utils/defect-fulcrums'
import {defectCatalogId} from '../utils/processor-fulcrum-count'
import type {AggregateDraft} from './aggregate-draft-api'

type SentChoices = {bearings?: unknown; defects?: unknown; expectedGraphSha256?: string}

/** Сверяет выбор оператора с независимым чтением после записи, включая порядок опор. */
export function verifyCatalogSelection(sent: SentChoices, saved: AggregateDraft) {
    if (sent.bearings) {
        const actual = new Map(nestedItems(saved.bearings).map((row) => [row.id, row]))
        for (const row of nestedItems(sent.bearings)) {
            if (row.id === '__fp__' || (row.catalogItemId == null && row.rawTargetNo == null))
                continue
            const match = actual.get(row.id)
            if (
                !match ||
                match.catalogItemId !== row.catalogItemId ||
                (row.rawTargetNo != null && match.rawTargetNo !== row.rawTargetNo) ||
                bearingFulcrumId(match) !== bearingFulcrumId(row)
            )
                throw Error('После записи изменилась модель подшипника, его опора или позиция.')
        }
    }
    const selected = nestedItems(sent.defects).filter(
        (row) => row.selectedProcessorSourceId !== undefined,
    )
    if (!selected.length) return
    const actual = new Map(nestedItems(saved.possible_defects).map((row) => [row.id, row]))
    for (const row of selected) {
        const match = actual.get(row.id)
        if (
            !match ||
            match.selectedProcessorSourceId !== undefined ||
            match.nativeWorkingDsId !== row.id ||
            match.processorSourceId !== row.selectedProcessorSourceId ||
            typeof match.processorSourceSha256 !== 'string' ||
            match.processorSourceSha256.toUpperCase() !== sent.expectedGraphSha256?.toUpperCase() ||
            defectCatalogId(match.diag_state_id) !== defectCatalogId(row.diag_state_id) ||
            match.block !== row.block ||
            !sameConfiguration(defectFulcrumIds(match), defectFulcrumIds(row))
        )
            throw Error('После записи изменилось назначение правила.')
    }
}
