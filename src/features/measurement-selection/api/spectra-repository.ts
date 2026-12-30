import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {AcousticPeriod, AcousticRecord} from '../model/spectra'

const limit = 100
const integer = z.number().int()
const payloadSha = z.string().regex(/^[a-fA-F0-9]{64}$/)
const timestamp = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/)
    .refine((value) => Number.isFinite(Date.parse(value)))
const periodSchema = z
    .object({
        source: z.literal('archive'),
        ts: timestamp,
        acsTypes: z.array(integer).optional(),
        objectIdKnown: z.boolean(),
        objectId: z.string().min(1).nullable(),
    })
    .refine(({objectIdKnown, objectId}) => objectIdKnown === (objectId !== null))
const recordFields = z.object({
    source: z.literal('archive'),
    aggregateContext: z
        .object({
            status: z.enum(['resolved', 'unresolved']),
            uid: integer.nullable(),
            unitId: z.string().nullable(),
            name: z.string().nullable(),
            placementId: integer.nullable(),
            placementName: z.string().nullable(),
        })
        .optional(),
    recordKind: z.enum(['vector', 'scalar']),
    recordId: integer.positive(),
    pointNo: integer,
    sourcePointNo: integer,
    direction: integer,
    devType: integer,
    acsType: integer,
    acsMode: integer,
    units: integer,
    scale: integer,
    upperFreq: z.number(),
    lowHigh: z.number().nullable(),
    sourceComment: z.string(),
    value: z.number().nullable(),
    sampleCount: integer
        .nonnegative()
        .nullish()
        .transform((value) => value ?? undefined),
    payloadSha256: payloadSha.nullish().transform((value) => value ?? undefined),
    filterFreq: z.number().nullish(),
    lowerSetpoint: z.number().nullable().optional(),
    upperSetpoint: z.number().nullable().optional(),
})
const recordSchema = recordFields.refine(
    ({recordKind, value}) => (recordKind === 'scalar') === (value !== null),
)

const savedRecordFields = recordFields.extend({
    source: z.literal('savedMeasurements'),
    rotationFrequencyHz: z.number().nullish(),
    scale: integer.nullable(),
    filterFreq: z.number().nullable(),
    sensorIndex: integer.nullish(),
    payloadSha256: payloadSha,
})
const savedVectorSchema = savedRecordFields.extend({
    recordKind: z.literal('vector'),
    value: z.null(),
    sampleCount: integer.positive(),
})
const savedScalarSchema = savedRecordFields.extend({
    recordKind: z.literal('scalar'),
    value: z.number(),
    legacyFilterFreqRaw: z.number().nullish(),
})

const savedAcousticTypes = [1, 2, 3] as const
type SavedAcousticType = (typeof savedAcousticTypes)[number]

/** Проверяет, есть ли в периоде сохранённый спектр, сигнал или скаляр. */
export function hasSavedAcousticRecords(acsTypes: number[]) {
    return savedAcousticTypes.some((type) => acsTypes.includes(type))
}

function pageSchema(uid: number | null, offset: number) {
    return z.object({
        uid: z.literal(uid),
        contractVersion: z.literal(1),
        limit: z.literal(limit),
        offset: z.literal(offset),
        hasMore: z.boolean(),
    })
}

function nextOffset(offset: number, count: number, hasMore: boolean) {
    if (!hasMore) return undefined
    const next = offset + count
    if (count !== limit || next > 1_000_000) throw Error('Некорректная страница измерений')
    return next
}

/** Загружает страницу дат архива по числовому ключу или MEAS27 по исходной строке. */
export function getAcousticPeriods(
    id: number | string,
    from: string,
    till: string,
    offset: number,
): Promise<{items: AcousticPeriod[]; nextOffset: number | undefined}> {
    const saved = typeof id === 'string'
    const selector = saved
        ? {unitId: id, source: 'savedMeasurements'}
        : {uid: id, source: 'archive'}
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticPeriods,
            data: {...selector, from, till, limit, offset},
        },
        (data) => {
            const schema = pageSchema(saved ? null : id, offset).extend({
                from: z.literal(from),
                till: z.literal(till),
            })
            const page = saved
                ? schema
                      .extend({
                          unitId: z.literal(id),
                          ownership: z.literal('byUnitId'),
                          databaseWritePerformed: z.literal(false),
                          periods: z
                              .array(
                                  z.object({
                                      source: z.literal('savedMeasurements'),
                                      ts: timestamp,
                                      unitId: z.literal(id),
                                      objectIdKnown: z.literal(false),
                                      objectId: z.null(),
                                      acsTypes: z.array(integer),
                                  }),
                              )
                              .max(limit),
                      })
                      .parse(data)
                : schema.extend({periods: z.array(periodSchema).max(limit)}).parse(data)
            return {
                items: page.periods satisfies AcousticPeriod[],
                nextOffset: nextOffset(offset, page.periods.length, page.hasMore),
            }
        },
    )
}

/** Читает страницу метаданных периода. Для MEAS27 запрашивает один тип измерений. */
export function getAcousticRecords(
    uid: number,
    period: AcousticPeriod,
    offset: number,
    acsType: SavedAcousticType = 1,
) {
    const {source, ts, objectIdKnown, objectId} = period
    const saved = period.source === 'savedMeasurements'
    const selector = saved ? {unitId: period.unitId, acsType} : {uid, objectIdKnown, objectId}
    const savedRecordSchema = acsType === 3 ? savedScalarSchema : savedVectorSchema
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticRecords,
            data: {...selector, source, ts, limit, offset},
        },
        (data) => {
            const schema = pageSchema(saved ? null : uid, offset).extend({
                source: z.literal(source),
                ts: z.literal(ts),
                objectIdKnown: z.literal(objectIdKnown),
                objectId: z.literal(objectId),
            })
            const page = saved
                ? schema
                      .extend({
                          unitId: z.literal(period.unitId),
                          databaseWritePerformed: z.literal(false),
                          records: z
                              .array(
                                  savedRecordSchema.extend({
                                      unitId: z.literal(period.unitId),
                                      acsType: z.literal(acsType),
                                  }),
                              )
                              .max(limit),
                      })
                      .parse(data)
                : schema.extend({records: z.array(recordSchema).max(limit)}).parse(data)
            return {
                items: page.records satisfies AcousticRecord[],
                nextOffset: nextOffset(offset, page.records.length, page.hasMore),
            }
        },
    )
}

/** Читает все страницы метаданных поддерживаемых записей периода. */
export async function readAcousticRecords(
    uid: number,
    period: AcousticPeriod,
    signal: AbortSignal,
) {
    async function readPages(acsType?: SavedAcousticType) {
        const items: AcousticRecord[] = []
        let offset: number | undefined = 0
        while (offset !== undefined) {
            signal.throwIfAborted()
            const page = await getAcousticRecords(uid, period, offset, acsType)
            signal.throwIfAborted()
            items.push(...page.items)
            offset = page.nextOffset
        }
        return items
    }

    if (period.source === 'archive') return readPages()
    const types = savedAcousticTypes.filter((type) => period.acsTypes.includes(type))
    return (await Promise.all(types.map(readPages))).flat()
}
