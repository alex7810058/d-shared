import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'

import type {SeriesRecord} from '../model/calculations'

const physicalAxisSchema = z.object({
    available: z.literal(true),
    unit: z.enum(['Hz', 'ms', 's', 'sample']),
    origin: z.number().finite(),
    step: z.number().positive(),
    source: z.string().optional(),
})

const unavailableAxisSchema = z
    .object({
        available: z.literal(false),
        reason: z.string().optional(),
        unit: z.string().nullable().optional(),
        origin: z.number().nullable().optional(),
        step: z.number().nullable().optional(),
    })
    .loose()

const axisSchema = z.discriminatedUnion('available', [physicalAxisSchema, unavailableAxisSchema])

const seriesItemSchema = z.object({
    seriesIndex: z.number().int().nonnegative(),
    uid: z.number().nullable(),
    source: z.string(),
    recordKind: z.string(),
    recordId: z.number().int().positive(),
    acsType: z.number().int(),
    acsMode: z.number().int(),
    sampleCount: z.number().int().nonnegative(),
    offset: z.number().int().nonnegative(),
    count: z.number().int().nonnegative(),
    totalSampleCount: z.number().int().nonnegative(),
    encoding: z.enum(['float32le-base64', 'float64le-base64']),
    payloadBase64: z.string(),
    payloadSha256: z.string().nullish(),
    axis: axisSchema,
    hasMore: z.boolean(),
    databaseWritePerformed: z.boolean(),
})

const getAcousticSeriesResponseSchema = z.object({
    contractVersion: z.number(),
    databaseWritePerformed: z.boolean(),
    status: z.literal('SERIES_READY'),
    view: z.string(),
    oneRequest: z.boolean(),
    complete: z.boolean(),
    hasMore: z.boolean(),
    uid: z.number().nullable(),
    seriesCount: z.number().int().nonnegative(),
    totalSampleCount: z.number().int().nonnegative(),
    series: z.array(seriesItemSchema),
})

export type AcousticSeriesAxis = z.infer<typeof axisSchema>

export type AcousticSeriesItem = z.infer<typeof seriesItemSchema>

export type GetAcousticSeriesResponse = z.infer<typeof getAcousticSeriesResponseSchema>

export interface GetAcousticSeriesParams {
    uid?: number
    unitId?: string
    records: SeriesRecord[]
    view?: 'full' | 'fullSpectrum'
    groupId?: string
}

export {decodeFloatPayload} from '../utils/float-payload'

/** Получает сырые акустические ряды одним запросом (view: "full"). */
export async function getAcousticSeries(
    params: GetAcousticSeriesParams,
    signal?: AbortSignal,
): Promise<GetAcousticSeriesResponse> {
    if (params.uid === undefined && params.unitId === undefined) {
        throw new Error('Не задан uid или unitId агрегата')
    }
    if (params.uid !== undefined && (!Number.isSafeInteger(params.uid) || params.uid <= 0)) {
        throw new Error('Некорректный uid агрегата')
    }
    if (params.unitId !== undefined && !params.unitId) {
        throw new Error('Некорректный unitId агрегата')
    }
    const data: Record<string, unknown> = {
        view: params.view ?? 'full',
        records: params.records,
    }

    if (params.uid !== undefined) {
        data.uid = params.uid
    } else if (params.unitId !== undefined) {
        data.unitId = params.unitId
    }

    if (params.view === 'fullSpectrum' && params.groupId) {
        data.groupId = params.groupId
    }

    const response = await diezApi.request<GetAcousticSeriesResponse>(
        {
            iface: apiIfaces.diaes,
            method: 'getAcousticSeries',
            data,
        },
        (raw) => getAcousticSeriesResponseSchema.parse(raw),
        {isCurrent: () => !signal?.aborted},
    )
    signal?.throwIfAborted()
    return response
}
