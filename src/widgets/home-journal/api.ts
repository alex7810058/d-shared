import {z} from 'zod'

import {parseRepairs, repairEdits, type RepairDates} from '@/entities/block-repairs'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const id = z.string().regex(/^[1-9]\d*$/)
const version = z.object({
    version: z.number().int().positive(),
    action: z.enum(['create', 'edit', 'delete', 'restore']),
    authorId: z.number().int().positive(),
    authorName: z.string(),
    changedAt: z.iso.datetime({offset: true}),
    text: z.string(),
})
const entry = version.extend({
    id,
    source: z.enum(['note', 'repair', 'forecast']),
    deleted: z.boolean(),
    createdAt: z.iso.datetime({offset: true}),
    createdBy: z.string(),
    repairs: z.array(
        z.object({
            blockId: z.string(),
            blockName: z.string(),
            previous: z.iso.date().nullable(),
            date: z.iso.date().nullable(),
        }),
    ),
})
export type Entry = z.infer<typeof entry>
export type Revision = z.infer<typeof version>
type Ref = Pick<Entry, 'id' | 'version'>
export type Change =
    | {action: 'create'; text: string}
    | ({action: 'edit'; text: string} & Ref)
    | ({action: 'delete' | 'restore'} & Ref)
    | {action: 'repair'; source: RepairDates; date: string; text: string; selected: string[]}

/** Читает страницу действующих или удалённых записей выбранного агрегата. */
export function getJournal(uid: number, deleted: boolean, signal: AbortSignal, before?: string) {
    signal.throwIfAborted()
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getUnitJournal,
            data: {uid, deleted, before},
        },
        (value) =>
            z
                .object({
                    uid: z.literal(uid),
                    items: z.array(entry.extend({deleted: z.literal(deleted)})),
                    next: id.nullable(),
                })
                .parse(value),
        {isCurrent: () => !signal.aborted},
    )
}

/** Загружает версии одной записи от новых к старым. */
export function getHistory(uid: number, entryId: string, signal: AbortSignal, before?: string) {
    signal.throwIfAborted()
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getUnitJournalHistory,
            data: {uid, id: entryId, before},
        },
        (value) =>
            z
                .object({
                    uid: z.literal(uid),
                    id: z.literal(entryId),
                    items: z.array(version),
                    next: id.nullable(),
                })
                .parse(value),
        {isCurrent: () => !signal.aborted},
    )
}

/** Сохраняет изменение журнала и возвращает обновлённые даты при регистрации ремонта. */
export async function saveChange(uid: number, change: Change) {
    if (change.action === 'repair') {
        const {source, selected, date, text} = change
        if (source.uid !== uid) throw new Error('Агрегат изменился')
        const blocks = repairEdits(source, new Map(selected.map((key) => [key, date])))
        return diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.recordJournalRepair,
                data: {
                    uid,
                    blocks,
                    selected,
                    date,
                    text,
                    utcOffsetMinutes: -new Date().getTimezoneOffset(),
                },
            },
            (value) => parseRepairs(uid, value),
        )
    }
    await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.changeUnitJournalEntry,
            data: {uid, ...change},
        },
        (value) => z.object({id, version: z.number().int().positive()}).parse(value),
    )
    return null
}
