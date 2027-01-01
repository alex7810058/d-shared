import {expect, test} from 'vitest'

import {forecastSelection} from './forecast-availability'

const points = [1, 2, 3].map((value, index) => ({
    value,
    index,
    runId: index,
    time: 1000,
    micros: index,
}))
const row = {key: '1', label: 'Виброскорость', points}

test('исключает нулевую историю и слишком длинный прогноз, оставляет постоянный ненулевой ряд', () => {
    const zero = {...row, points: points.map((p) => ({...p, value: 0}))}
    const constant = {...row, points: points.map((p) => ({...p, value: 1}))}
    const far = {...row, failureDate: '2100-01-01T00:00:00Z'}
    expect(forecastSelection([zero, constant, far], 10).rows).toEqual([constant])
})

test('различает микросекунды и не считает повтор одной точки отдельным замером', () => {
    expect(forecastSelection([row], 10).rows).toEqual([row])
    expect(
        forecastSelection([{...row, points: [points[0]!, points[0]!, points[1]!]}], 10).rows,
    ).toEqual([])
})
test('пропускает конфликтующие значения одного времени, сохраняя подходящие ряды', () => {
    const conflict = {...row, points: [...points, {...points[2]!, value: 8}]}
    expect(forecastSelection([row, conflict], 10).rows).toEqual([row])
    expect(forecastSelection([conflict], 10).reason).toMatch(/разные значения/)
})
test('учитывает шаг прогноза и приоритет даты отказа над нулевым интервалом', () => {
    const short = {...row, failureDate: '1970-01-01T12:00:01.000002Z'}
    const long = {...row, failureDate: '1970-01-02T00:00:00Z'}
    expect(forecastSelection([row, short, long], 0).rows).toEqual([long])
    expect(forecastSelection([row, short, long], 10).rows).toEqual([row, long])
})
