import type {OperationsSpectraEntry} from '../model/canonical-acoustics'

export function parseAggregateUid(sourceId: string | undefined): number {
    if (!sourceId || !/^\d+$/.test(sourceId)) return 0
    const uid = Number(sourceId)
    return Number.isSafeInteger(uid) && uid > 0 ? uid : 0
}

/** canonical-каталог принадлежит агрегату по uid; unitId не участвует в DSP-выборе. */
export function entryBelongsToAggregate(entry: OperationsSpectraEntry, uid: number): boolean {
    return entry.uid === uid
}

/** Фильтрует набор записей, оставляя только относящиеся к текущему агрегату. */
export function filterEntriesForAggregate(
    entries: OperationsSpectraEntry[],
    uid: number,
): OperationsSpectraEntry[] {
    return entries.filter((entry) => entryBelongsToAggregate(entry, uid))
}
