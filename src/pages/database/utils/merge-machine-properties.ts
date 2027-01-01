import type {AggregateDraft} from '../api/aggregate-draft-api'

/** Переносит свойства из ответа сервера, сохраняя разметку и состав из редактора. */
export function mergeMachineProperties(
    draft: AggregateDraft,
    saved: AggregateDraft,
): AggregateDraft {
    const stored = saved.shafts.find((row) => row.id === '__fp__')
    const marker = {
        ...draft.shafts.find((row) => row.id === '__fp__'),
        id: '__fp__',
    } as AggregateDraft['shafts'][number]
    const key = '_dies_aggregate_properties_v1'
    if (stored && key in stored) marker[key] = stored[key]
    else delete marker[key]
    const shafts = draft.shafts.map((row) => (row.id === '__fp__' ? marker : row))
    if (stored && !shafts.includes(marker)) shafts.splice(saved.shafts.indexOf(stored), 0, marker)
    return {
        ...draft,
        name: saved.name,
        unitid: saved.unitid,
        last_updated_at: saved.last_updated_at,
        shafts,
    }
}
