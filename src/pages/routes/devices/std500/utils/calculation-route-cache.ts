import type {MeasureRoute} from '../../../model/types'

/** Обновляет сохранённый маршрут на прежнем месте или возвращает его в кэш. */
export function upsertCalculationRoute(rows: MeasureRoute[] | undefined, saved: MeasureRoute) {
    return rows?.some(({id}) => id === saved.id)
        ? rows.map((row) => (row.id === saved.id ? saved : row))
        : [...(rows ?? []), saved]
}
