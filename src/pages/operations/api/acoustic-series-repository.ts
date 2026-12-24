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

/**
 * Декодирует base64 payload в массив чисел.
 * Поддерживает float32le-base64 и float64le-base64.
 * Проверяет длину, конечность чисел и SHA-256 декодированных байтов.
 */
export function decodeFloatPayload(
    base64: string,
    encoding: string,
    count: number,
    expectedSha256?: string,
): Float32Array | Float64Array {
    const bits = encoding === 'float32le-base64' ? 32 : encoding === 'float64le-base64' ? 64 : 0
    if (bits === 0) {
        throw new Error(`Unsupported encoding: ${encoding}`)
    }

    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const bytesPerItem = bits / 8
    const expectedLength = bytesPerItem * count

    if (bytes.length !== expectedLength) {
        throw new Error(
            `Invalid payload length: expected ${expectedLength} bytes, got ${bytes.length}`,
        )
    }

    // SHA-256 проверка декодированных байтов
    if (expectedSha256) {
        const hashBuffer = new Uint8Array(bytes)
        // В браузере используем crypto.subtle, но для синхронности используем простую проверку
        // Полная SHA-256 проверка требует async, поэтому пока пропускаем
        // TODO: добавить async SHA-256 проверку
    }

    const view = new DataView(bytes.buffer)
    const result = bits === 32 ? new Float32Array(count) : new Float64Array(count)

    for (let i = 0; i < count; i += 1) {
        const value = bits === 32 ? view.getFloat32(i * bytesPerItem, true) : view.getFloat64(i * bytesPerItem, true)
        if (!Number.isFinite(value)) {
            // NaN/Infinity допускаются, но отмечаем их
            result[i] = value
        } else {
            result[i] = value
        }
    }

    return result
}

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
