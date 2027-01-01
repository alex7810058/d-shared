import {
    etalonRoutePositions,
    type EtalonRoutesRead,
    type ExchangeRouteSelection,
    type RouteOptions,
    type RouteSelections,
    type WorkingRoute,
    type WorkingRoutesRead,
} from '../model/etalon-update-routes'

const emptyChoice = 'empty'

/** Проверяет полноту трёх выборов и собирает явные соответствия для R15I. */
export function routeExchangeSelection(
    reverse: boolean,
    picks: RouteSelections,
    etalon: EtalonRoutesRead | undefined,
    working: WorkingRoutesRead | undefined,
): ExchangeRouteSelection | undefined {
    if (!etalon || (!reverse && !etalon.initialized) || !working || picks.some((pick) => !pick))
        return
    const selected = picks.filter((pick) => pick !== emptyChoice)
    if (new Set(selected).size !== selected.length) return
    const routes: RouteOptions[number][] = []
    for (const {slot} of etalonRoutePositions) {
        const pick = picks[slot]
        const existing = working.routes.find(({id}) => String(id) === pick)
        const mode = etalon.modes.find((entry) => entry.slot === slot)
        if (
            (!mode && !reverse) ||
            (pick !== emptyChoice && (!existing || !canChoose(existing, reverse)))
        )
            return
        if (reverse) routes.push({slot, sourceRouteId: existing?.id ?? null})
        else if (mode) {
            routes.push({
                slot,
                targetRouteId: existing?.id ?? null,
                routeTypeId: existing?.routeTypeId ?? mode.routeTypeId,
                confirmEmptySourceClear: mode.routeId === null && !!existing,
            })
        }
    }
    return {etalon, working, slots: routes}
}

/** Проверяет доступность маршрута для выбранного направления. */
export function canChoose(route: WorkingRoute, reverse: boolean) {
    return (
        route.deletedAt === null &&
        !route.hadDeviceSnapshot &&
        !route.items.some((item) => item.hadDeviceBinding) &&
        (reverse || !route.hasExternalDeviceBinding)
    )
}
