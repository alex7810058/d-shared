import type {OperationsSpectraEntry} from '../model/canonical-acoustics'

/** canonical-каталог принадлежит агрегату по uid; unitId не участвует в DSP-выборе. */
export function entryBelongsToAggregate(
    entry: OperationsSpectraEntry,
    uid: number,
): boolean {
    return entry.uid === uid
}

/** Фильтрует набор записей, оставляя только относящиеся к текущему агрегату. */
export function filterEntriesForAggregate(
    entries: OperationsSpectraEntry[],
    uid: number,
): OperationsSpectraEntry[] {
    return entries.filter((entry) => entryBelongsToAggregate(entry, uid))
}
