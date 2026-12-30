import {z} from 'zod'

import {apiIfaces} from '@/shared/api/api-ifaces'
import {apiMethods} from '@/shared/api/api-methods'
import {diezApi} from '@/shared/api/diez/diez-api'

import {
    periodForRecord,
    toCanonicalSpectraEntry,
    type CanonicalAcousticPeriod,
    type CanonicalAcousticRecord,
    type OperationsSpectraEntry,
} from '../model/canonical-acoustics'

const timestamp = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/)
const source = z.enum(['archive', 'savedMeasurements', 'measurementSamples'])

const periodSchema = z
    .object({
        source,
        ts: timestamp,
        objectIdKnown: z.boolean(),
        objectId: z.string().nullable(),
        unitId: z.string().optional(),
        acsTypes: z.array(z.number().int()).optional(),
        recordCount: z.number().int().nonnegative().optional(),
        measurementId: z.string().nullable().optional(),
    })
    .loose()

const recordSchema = z
    .object({
        source,
        recordKind: z.enum(['vector', 'scalar']),
        recordId: z.number().int().positive(),
        payloadSha256: z.string().nullish(),
        periodIndex: z.number().int().nonnegative().optional(),
        pointNo: z.number().int().optional(),
        acsType: z.number().int().optional(),
        acsMode: z.number().int().optional(),
    })
    .loose()

const periodsPageSchema = z
    .object({
        periods: z.array(periodSchema),
        hasMore: z.boolean(),
    })
    .loose()

const recordsPageSchema = z
    .object({
        records: z.array(recordSchema),
        hasMore: z.boolean(),
    })
    .loose()

export interface CatalogPage<T> {
    items: T[]
    nextOffset: number | undefined
}

function nextOffset(offset: number, count: number, hasMore: boolean): number | undefined {
    if (!hasMore) return undefined
    if (count <= 0) throw new Error('Пустая страница при hasMore=true')
    return offset + count
}

export function getAcousticPeriods({
    uid,
    from,
    till,
    limit = 100,
    offset = 0,
}: {
    uid: number
    from: string
    till: string
    limit?: number
    offset?: number
}): Promise<CatalogPage<CanonicalAcousticPeriod>> {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticPeriods,
            data: {uid, from, till, limit, offset},
        },
        (data) => {
            const page = periodsPageSchema.parse(data)
            return {
                items: page.periods,
                nextOffset: nextOffset(offset, page.periods.length, page.hasMore),
            }
        },
    )
}

export function getAcousticRecords({
    uid,
    period,
    limit = 100,
    offset = 0,
}: {
    uid: number
    period: CanonicalAcousticPeriod
    limit?: number
    offset?: number
}): Promise<CatalogPage<CanonicalAcousticRecord>> {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticRecords,
            data: {
                uid,
                source: period.source,
                ts: period.ts,
                objectIdKnown: period.objectIdKnown,
                objectId: period.objectId,
                limit,
                offset,
            },
        },
        (data) => {
            const page = recordsPageSchema.parse(data)
            return {
                items: page.records,
                nextOffset: nextOffset(offset, page.records.length, page.hasMore),
            }
        },
    )
}

export async function readAllAcousticPeriods(
    {uid, from, till, limit = 100}: {uid: number; from: string; till: string; limit?: number},
    signal?: AbortSignal,
): Promise<CanonicalAcousticPeriod[]> {
    const items: CanonicalAcousticPeriod[] = []
    let offset: number | undefined = 0
    while (offset !== undefined) {
        signal?.throwIfAborted()
        const page = await getAcousticPeriods({uid, from, till, limit, offset})
        signal?.throwIfAborted()
        items.push(...page.items)
        offset = page.nextOffset
    }
    return items
}

export async function readAllAcousticRecords(
    {uid, period, limit = 100}: {uid: number; period: CanonicalAcousticPeriod; limit?: number},
    signal?: AbortSignal,
): Promise<CanonicalAcousticRecord[]> {
    const items: CanonicalAcousticRecord[] = []
    let offset: number | undefined = 0
    while (offset !== undefined) {
        signal?.throwIfAborted()
        const page = await getAcousticRecords({uid, period, limit, offset})
        signal?.throwIfAborted()
        items.push(...page.items)
        offset = page.nextOffset
    }
    return items
}

export async function readCanonicalAcoustics({
    uid,
    name,
    from,
    till,
    signal,
}: {
    uid: number
    name: string
    from: string
    till: string
    signal?: AbortSignal
}): Promise<{periods: CanonicalAcousticPeriod[]; entries: OperationsSpectraEntry[]}> {
    const periods = await readAllAcousticPeriods({uid, from, till}, signal)
    const entries = new Map<string, OperationsSpectraEntry>()
    for (const period of periods) {
        const records = await readAllAcousticRecords({uid, period}, signal)
        for (const record of records) {
            if (record.source === 'measurementSamples') continue
            const exactPeriod = periodForRecord(record, periods, period)
            if (exactPeriod.source === 'measurementSamples') continue
            const entry = toCanonicalSpectraEntry(record, exactPeriod, uid, name)
            const previous = entries.get(entry.key)
            if (
                previous &&
                (previous.payloadSha256 ?? null) !== (entry.payloadSha256 ?? null)
            ) {
                throw new Error(`Конфликт payloadSha256 для записи ${entry.recordId}`)
            }
            entries.set(entry.key, entry)
        }
    }
    return {periods, entries: [...entries.values()]}
}
