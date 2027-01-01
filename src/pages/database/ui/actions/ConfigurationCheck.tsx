import {ConfigurationCheck as Check} from '@/entities/machine-properties'

import {aggregateDraftApi, type AggregateDraft} from '../../api/aggregate-draft-api'
import {draftForCheck} from '../../utils/draft-validation'

export function ConfigurationCheck({
    id,
    draft,
    masterShaftNo,
    standardRevision,
    blockId,
    properties,
}: {
    id: number
    draft?: AggregateDraft
    masterShaftNo?: number | null
    standardRevision?: number
    blockId?: string
    properties?: () => {name: string; unitid: string}
}) {
    async function load() {
        const current = draft ?? aggregateDraftApi.parse(await aggregateDraftApi.read(id), id)
        return draftForCheck(current, blockId)
    }
    return (
        <Check
            key={JSON.stringify([id, standardRevision, blockId])}
            blockId={blockId}
            id={id}
            draft={draft || properties ? load : undefined}
            standardRevision={standardRevision}
            masterShaftNo={masterShaftNo}
            properties={properties}
        />
    )
}
