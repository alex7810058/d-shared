import {lineColors, lineStyles, type LineStyle} from '../model/trend-line-styles'
import {smoothTrend} from './smooth-trend'
import {trendPlot} from './trend-plot'
import {timeDelta} from './trend-time'
import type {TrendForecasts, TrendSeries} from './trends'

const colors = ['#1764b0', '#a23917', '#18734b', '#7543a5', '#a32c66', '#296c77']

/** Ключ сглаженной линии в легенде. */
export function smoothedKey(key: string) {
    return JSON.stringify([key, 'smooth'])
}

/** Ключ прогнозной линии в легенде. */
export function forecastKey(key: string) {
    return JSON.stringify([key, 'forecast'])
}

function chartLines(series: TrendSeries[], showSmoothed: boolean, forecasts?: TrendForecasts) {
    const lines: TrendSeries[] = []
    for (const item of series) {
        const last = item.points.at(-1)
        if (!last) continue
        lines.push(item)
        if (showSmoothed)
            lines.push({
                ...item,
                key: smoothedKey(item.key),
                label: `${item.label} (по СКЗ)`,
                colorKey: item.key,
                smoothed: true,
                points: smoothTrend(item.points),
            })
        const forecast = forecasts?.get(item.key)
        if (!forecast) continue
        // Первая точка совпадает с последним диагнозом. Далее шаг Legacy равен половине суток.
        const points = [last]
        for (const point of forecast.points.slice(1)) {
            const previous = points.at(-1)!
            const gap = timeDelta(point, previous) > 12 * 60 * 60 * 1_000_000
            points.push({...point, runId: null, index: previous.index + (gap ? 2 : 1)})
        }
        lines.push({
            ...item,
            key: forecastKey(item.key),
            label: `${item.label} (${forecast.model ?? 'прогноз'})`,
            colorKey: item.key,
            forecast: true,
            points,
        })
    }
    return lines
}

/** Строит исходные и производные линии с общими цветом и масштабом. */
export function trendLines(
    series: TrendSeries[],
    showSmoothed: boolean,
    forecasts: TrendForecasts | undefined,
    size: {width: number; height: number},
    styles: Map<string, LineStyle>,
) {
    const {rows} = trendPlot(chartLines(series, showSmoothed, forecasts), size)
    const sources = new Map(
        rows
            .filter((row) => !row.colorKey)
            .map((row, index) => {
                const saved = styles.get(row.label)
                const color = saved?.color
                    ? lineColors[saved.color]
                    : (colors[index] ?? `hsl(${Math.round(index * 137.508) % 360}, 65%, 38%)`)
                return [
                    row.key,
                    {
                        color,
                        label: row.label,
                        index,
                        stroke: lineStyles[saved?.style ?? 'Сплошная'],
                    },
                ]
            }),
    )
    // Учитываем все точки один раз. В большом архиве массив не помещается в список аргументов Math.min.
    const bounds = {first: Infinity, last: -Infinity, left: Infinity, right: -Infinity}
    for (const row of rows) {
        for (const {time, x} of row.points) {
            bounds.first = Math.min(bounds.first, time)
            bounds.last = Math.max(bounds.last, time)
            bounds.left = Math.min(bounds.left, x)
            bounds.right = Math.max(bounds.right, x)
        }
    }
    return {
        bounds,
        rows: rows.map((row) => ({...row, source: sources.get(row.colorKey ?? row.key)!})),
    }
}
