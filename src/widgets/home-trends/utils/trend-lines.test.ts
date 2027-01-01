import {expect, test} from 'vitest'

import {trendLines} from './trend-lines'

test('считает границы большого графика с пропусками, одинаковым временем и будущими точками', () => {
    const points = Array.from({length: 500}, (_, i) => ({
        runId: i + 1,
        time: Math.floor(i / 2) * 1000,
        value: i,
        index: i,
    }))
    const series = Array.from({length: 242}, (_, i) => ({key: String(i), label: String(i), points}))
    const last = points.at(-1)!
    const future = {time: last.time + 43_200_000, value: 1000}
    const forecasts = new Map(series.map(({key}) => [key, {points: [last, future]}]))
    const {bounds, rows} = trendLines(
        series,
        false,
        forecasts,
        {width: 1000, height: 300},
        new Map(),
    )
    expect(bounds.first).toBe(0)
    expect(bounds.last).toBe(future.time)
    expect(rows[0]!.points.at(-1)).toMatchObject({
        x: rows[1]!.points[0]!.x,
        y: rows[1]!.points[0]!.y,
    })
    expect(rows[1]!.points[1]).toMatchObject({runId: null, x: bounds.right})
    expect(rows[3]!.points[1]!.x).toBe(bounds.right)
    expect(rows[0]!.ticks).toEqual(rows[1]!.ticks)
})
