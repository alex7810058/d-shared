import type {SpectraEntry} from '@/features/measurement-selection'

/**
 * Проверяет, принадлежит ли запись указанному агрегату.
 * Для архивных записей сверяется uid, для сохранённых — unitId.
 */
export function entryBelongsToAggregate(
    entry: SpectraEntry,
    uid: number,
    unitId: string | undefined,
): boolean {
    if (entry.source === 'savedMeasurements') {
        return (
            unitId !== undefined &&
            entry.period.source === 'savedMeasurements' &&
            entry.period.unitId === unitId
        )
    }
    return entry.uid === uid
}

/** Фильтрует набор записей, оставляя только относящиеся к текущему агрегату. */
export function filterEntriesForAggregate(
    entries: SpectraEntry[],
    uid: number,
    unitId: string | undefined,
): SpectraEntry[] {
    return entries.filter((entry) => entryBelongsToAggregate(entry, uid, unitId))
}
