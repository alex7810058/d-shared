import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'

import {timeDelta, trendIso, trendTime} from '../utils/trend-time'
import type {TrendForecasts, TrendSeries} from '../utils/trends'

const point = z.object({date: z.iso.datetime({offset: true}), value: z.number()})
const reply = z.object({
    series: z.array(z.object({points: z.array(point), model: z.string().optional()})),
})

// В методе тренда Hub использует failureDate только как конец линии. В архив дату не записывает.
// Дата отказа после последней точки имеет приоритет над интервалом из «Вида».
function withHorizon(row: TrendSeries, days: number) {
    const last = row.points.at(-1)!
    if (row.failureDate && timeDelta(trendTime(row.failureDate), last) > 0) return row
    if (days <= 0) return undefined
    if (days === 10) return {...row, failureDate: undefined}
    return {...row, failureDate: trendIso({...last, time: last.time + days * 86_400_000})}
}

/** Отправляет целые ряды. Усечение истории внутри ряда меняет результат сглаживания. */
export async function forecastTrends(
    uid: number,
    series: TrendSeries[],
    days = 10,
    signal?: AbortSignal,
) {
    signal?.throwIfAborted()
    const batches: TrendSeries[][] = []
    let count = 0
    let responseCount = 0
    for (const source of series) {
        if (!source.points.length || source.smoothed || source.forecast) continue
        const row = withHorizon(source, days)
        if (!row) continue
        if (row.points.length > 10000)
            throw new Error('В ряду больше 10 000 точек. Выберите меньший период.')
        let batch = batches.at(-1)
        const forecastCount = row.failureDate
            ? Math.ceil(
                  timeDelta(trendTime(row.failureDate), row.points.at(-1)!) / 43_200_000_000,
              ) + 1
            : 21
        if (forecastCount > 10000)
            throw new Error(
                'В прогнозе больше 10 000 точек. Проверьте дату отказа и интервал прогноза.',
            )
        if (
            !batch ||
            batch.length >= 50 ||
            count + row.points.length > 10000 ||
            responseCount + forecastCount > 10000
        ) {
            batch = []
            batches.push(batch)
            count = 0
            responseCount = 0
        }
        batch.push(row)
        count += row.points.length
        responseCount += forecastCount
    }
    const result: TrendForecasts = new Map()
    for (const batch of batches) {
        signal?.throwIfAborted()
        const data = {
            uid,
            utcOffsetMinutes: -new Date().getTimezoneOffset(),
            series: batch.map((row) => ({
                points: row.points.map((point) => ({
                    date: trendIso(point),
                    value: point.value,
                })),
                failureDate: row.failureDate ?? null,
            })),
        }
        const response = await diezApi.request(
            {iface: apiIfaces.diaes, method: apiMethods.prognoseForTrend, data},
            (raw) => reply.parse(raw),
            {timeoutMs: config.diezApi.prognosisTimeoutMs, isCurrent: () => !signal?.aborted},
        )
        signal?.throwIfAborted()
        if (response.series.length !== batch.length)
            throw new Error('Получены прогнозы не для всех рядов')
        response.series.forEach(({points, model}, i) => {
            const source = batch[i]
            const last = source?.points.at(-1)
            if (!source || !last || points.length < 2) return
            const values = points.map(({date, value}) => ({...trendTime(date), value}))
            if (
                timeDelta(values[0]!, last) !== 0 ||
                values.some((p, j) => j > 0 && timeDelta(p, values[j - 1]!) <= 0)
            )
                throw new Error('Даты прогноза не соответствуют исходному ряду')
            result.set(source.key, {model, points: values})
        })
    }
    return result
}
