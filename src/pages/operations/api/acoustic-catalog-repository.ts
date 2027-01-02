import {z} from 'zod'

import {apiIfaces} from '@/shared/api/api-ifaces'
import {diezApi} from '@/shared/api/diez/diez-api'

import {
    periodForRecord,
    toCanonicalSpectraEntry,
    type CanonicalAcousticLoadError,
    type CanonicalAcousticPeriod,
    type CanonicalAcousticRecord,
    type OperationsSpectraEntry,
} from '../model/canonical-acoustics'

const timestamp = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/)
    .refine((value) => Number.isFinite(Date.parse(value)))
const source = z.enum(['archive', 'savedMeasurements', 'measurementSamples'])
const payloadSha = z.string().regex(/^[a-fA-F0-9]{64}$/)
const integer = z.number().int()

const periodSchema = z
    .object({
        source,
        ts: timestamp,
        objectIdKnown: z.boolean(),
        objectId: z.string().nullable(),
        unitId: z.string().optional(),
        acsTypes: z.array(integer).optional(),
        recordCount: z.number().int().nonnegative().optional(),
        measurementId: z.string().nullable().optional(),
    })

const aggregateContextSchema = z
    .object({
        status: z.enum(['resolved', 'unresolved']),
        uid: integer.nullable(),
        unitId: z.string().nullable(),
        name: z.string().nullable(),
        placementId: integer.nullable(),
        placementName: z.string().nullable(),
    })
    .optional()

const recordSchema = z
    .object({
        source,
        aggregateContext: aggregateContextSchema,
        recordKind: z.enum(['vector', 'scalar']),
        recordId: integer.positive(),
        pointNo: integer,
        sourcePointNo: integer,
        direction: integer,
        devType: integer,
        acsType: integer,
        acsMode: integer,
        units: integer,
        scale: integer.nullable(),
        upperFreq: z.number(),
        lowHigh: z.number().nullable(),
        sourceComment: z.string(),
        value: z.number().nullable(),
        sampleCount: integer
            .nonnegative()
            .nullish()
            .transform((value) => value ?? undefined),
        payloadSha256: payloadSha.nullish(),
        periodIndex: z.number().int().nonnegative().optional(),
        filterFreq: z.number().nullish(),
        rotationFrequencyHz: z.number().nullish(),
        legacyFilterFreqRaw: z.number().nullish(),
        sensorIndex: integer.nullish(),
        lowerSetpoint: z.number().nullable().optional(),
        upperSetpoint: z.number().nullable().optional(),
    })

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
    const next = offset + count
    if (count <= 0 || next <= offset || next > 1_000_000) {
        throw new Error('Некорректная страница canonical-каталога')
    }
    return next
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error)
}

function validateRequest(uid: number, limit: number, offset: number): void {
    if (!Number.isSafeInteger(uid) || uid <= 0) throw new Error('Некорректный uid агрегата')
    if (!Number.isSafeInteger(limit) || limit <= 0) throw new Error('Некорректный limit каталога')
    if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Некорректный offset каталога')
}

export async function getAcousticPeriods(
    {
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
    },
    signal?: AbortSignal,
): Promise<CatalogPage<CanonicalAcousticPeriod>> {
    validateRequest(uid, limit, offset)
    const page = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: 'getAcousticPeriods',
            data: {uid, from, till, limit, offset},
        },
        (data) => {
            const parsed = periodsPageSchema.parse(data)
            return {
                items: parsed.periods,
                nextOffset: nextOffset(offset, parsed.periods.length, parsed.hasMore),
            }
        },
        {isCurrent: () => !signal?.aborted},
    )
    signal?.throwIfAborted()
    return page
}

export async function getAcousticRecords(
    {
        uid,
        period,
        limit = 100,
        offset = 0,
    }: {
        uid: number
        period: CanonicalAcousticPeriod
        limit?: number
        offset?: number
    },
    signal?: AbortSignal,
): Promise<CatalogPage<CanonicalAcousticRecord>> {
    validateRequest(uid, limit, offset)
    const page = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: 'getAcousticRecords',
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
            const parsed = recordsPageSchema.parse(data)
            return {
                items: parsed.records,
                nextOffset: nextOffset(offset, parsed.records.length, parsed.hasMore),
            }
        },
        {isCurrent: () => !signal?.aborted},
    )
    signal?.throwIfAborted()
    return page
}

export async function readAllAcousticPeriods(
    {uid, from, till, limit = 100}: {uid: number; from: string; till: string; limit?: number},
    signal?: AbortSignal,
): Promise<CanonicalAcousticPeriod[]> {
    const items: CanonicalAcousticPeriod[] = []
    const visited = new Set<number>()
    let offset: number | undefined = 0
    while (offset !== undefined) {
        if (visited.has(offset)) throw new Error('Повторяющийся offset canonical-периодов')
        visited.add(offset)
        signal?.throwIfAborted()
        const page = await getAcousticPeriods({uid, from, till, limit, offset}, signal)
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
    const visited = new Set<number>()
    let offset: number | undefined = 0
    while (offset !== undefined) {
        if (visited.has(offset)) throw new Error('Повторяющийся offset canonical-записей')
        visited.add(offset)
        signal?.throwIfAborted()
        const page = await getAcousticRecords({uid, period, limit, offset}, signal)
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
}): Promise<{
    periods: CanonicalAcousticPeriod[]
    entries: OperationsSpectraEntry[]
    errors: CanonicalAcousticLoadError[]
}> {
    const periods = await readAllAcousticPeriods({uid, from, till}, signal)
    const entries = new Map<string, OperationsSpectraEntry>()
    const errors: CanonicalAcousticLoadError[] = []
    for (const period of periods) {
        if (period.source === 'measurementSamples') continue
        try {
            const records = await readAllAcousticRecords({uid, period}, signal)
            for (const record of records) {
                if (record.source === 'measurementSamples') continue
                try {
                    const exactPeriod = periodForRecord(record, periods, period)
                    if (exactPeriod.source === 'measurementSamples') continue
                    const entry = toCanonicalSpectraEntry(record, exactPeriod, uid, name)
                    entries.set(entry.key, entry)
                } catch (error) {
                    if (signal?.aborted) throw error
                    errors.push({period, message: errorMessage(error)})
                }
            }
        } catch (error) {
            if (signal?.aborted) throw error
            errors.push({period, message: errorMessage(error)})
        }
    }
    return {periods, entries: [...entries.values()], errors}
}
