import {timeDelta, trendTime} from './trend-time'
import type {TrendSeries} from './trends'

function unavailable(row: TrendSeries, days: number) {
    const last = row.points.at(-1)
    if (!last || row.points.length < 3)
        return 'Для прогноза нужны минимум три замера в разное время'
    if (row.points.length > 10000) return 'В ряду больше 10 000 точек. Выберите меньший период'
    const horizon = row.failureDate ? timeDelta(trendTime(row.failureDate), last) : 0
    if (days <= 0 && horizon <= 0) return 'Задайте положительный интервал прогноза'
    const steps = horizon > 0 ? Math.ceil(horizon / 43_200_000_000) : days * 2
    if (steps <= 1) return 'До даты отказа осталось не больше 12 часов'
    if (steps + 1 > 10000) return 'В прогнозе больше 10 000 точек. Проверьте дату отказа'
    if (row.points.every((point) => point.value === 0))
        return 'Все значения за выбранный период равны нулю'
    // Hub исключает совпадающие пары времени и значения. Конфликт до трёх
    // последних замеров может отсеяться по дате ремонта или глубине истории.
    let distinct = 0
    let previous: TrendSeries['points'][number] | undefined
    for (let i = row.points.length - 1; i >= 0; i--) {
        const point = row.points[i]!
        if (previous && timeDelta(point, previous) === 0) {
            if (Math.fround(previous.value) !== Math.fround(point.value))
                return 'В одно время записаны разные значения. Выберите другой период'
            continue
        }
        if (distinct === 3) return
        previous = point
        distinct++
    }
    if (distinct < 3) return 'Для прогноза нужны минимум три замера в разное время'
}

/** Оставляет для запроса только ряды, по которым Hub может продолжить график. */
export function forecastSelection(series: TrendSeries[], days: number) {
    const reasons = new Set<string>()
    const rows = series.filter((row) => {
        const reason = unavailable(row, days)
        if (reason) reasons.add(reason)
        return !reason
    })
    const reason = !series.length ? 'Выберите ряд на графике' : [...reasons].join('. ')
    return {rows, reason}
}
