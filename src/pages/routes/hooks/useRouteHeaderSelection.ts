import {toast} from 'sonner'

import type {MeasureRoute} from '../model/types'
import {creationTemplate} from '../utils/creation-template'
import {
    measurementRouteLabel,
    measurementRouteOptions,
    missingMeasurementRouteOptions,
    sortMeasurementRouteOptions,
} from '../utils/route-selection'
import type {RoutesPageModel} from './useRoutes'

/** Переключает сохранённый маршрут или открывает создание отсутствующего вида. */
export function useRouteHeaderSelection(page: RoutesPageModel, route: MeasureRoute) {
    const routeId = String(route.id)
    const savedRoutes = page.routes.data ?? []
    const savedRoute = savedRoutes.find((row) => row.id === route.id)
    const routes = savedRoute ? savedRoutes : [route, ...savedRoutes]
    const types = page.types.data ?? []
    const placeholders = missingMeasurementRouteOptions(routes, types)
    const options = sortMeasurementRouteOptions([
        ...measurementRouteOptions(routes, types),
        ...placeholders,
    ])
    const savedOption = options.find(({value}) => value === routeId)
    let selectedLabel: string | undefined
    if (savedOption) {
        const savedLabel = measurementRouteLabel(savedRoute ?? route, types)
        selectedLabel =
            measurementRouteLabel(route, types) + savedOption.label.slice(savedLabel.length)
    }
    return {
        options,
        value: routeId,
        selectedLabel,
        select: (value: string) => {
            const nextPlaceholder = placeholders.find((option) => option.value === value)
            if (nextPlaceholder) {
                const type = types.find(
                    (row) => creationTemplate(row.name) === nextPlaceholder.value,
                )
                if (!type) {
                    toast.warning(
                        'Выбранный вид маршрута отсутствует в справочнике. Повторите загрузку маршрутов.',
                    )
                    return
                }
                page.create({typeId: type.id})
            } else if (value !== routeId) page.select('route', value)
        },
    }
}
