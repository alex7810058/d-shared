import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'

import type {SeriesRecord} from '../model/calculations'

const axisSchema = z.object({
    available: z.boolean(),
    unit: z.string(),
    origin: z.number(),
    step: z.number(),
    source: z.string().optional(),
})

const seriesItemSchema = z.object({
    seriesIndex: z.number(),
    uid: z.number().nullable(),
    source: z.string(),
    recordKind: z.string(),
    recordId: z.number(),
    acsType: z.number(),
    acsMode: z.number(),
    sampleCount: z.number(),
    offset: z.number(),
    count: z.number(),
    totalSampleCount: z.number(),
    encoding: z.string(),
    payloadBase64: z.string(),
    payloadSha256: z.string(),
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
    seriesCount: z.number(),
    totalSampleCount: z.number(),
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

/**
 * Получает сырые акустические ряды одним запросом (view: "full").
 * Один бизнес-запрос = один полный ответ, без чанков.
 */
export function getAcousticSeries(
    params: GetAcousticSeriesParams,
): Promise<GetAcousticSeriesResponse> {
    const data: Record<string, unknown> = {
        view: params.view ?? 'full',
        records: params.records,
    }

    // unitId вместо uid — только для savedMeasurements
    if (params.unitId !== undefined) {
        data.unitId = params.unitId
    } else if (params.uid !== undefined) {
        data.uid = params.uid
    }

    if (params.view === 'fullSpectrum' && params.groupId) {
        data.groupId = params.groupId
    }

    return diezApi.request<GetAcousticSeriesResponse>(
        {
            iface: apiIfaces.diaes,
            method: 'getAcousticSeries',
            data,
        },
        (raw) => getAcousticSeriesResponseSchema.parse(raw),
    )
}
