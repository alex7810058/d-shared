import type {RouteItem} from '../../../model/types'
import {routeItemInGroup, type CalculationRouteGroup} from '../../../utils/route-tree-actions'
import type {CalculationRouteLoadPlan} from '../api/calculation-route-load'
import type {
    CalculationFulcrumDraftPlan,
    CalculationFulcrumPlan,
    CalculationFulcrumScope,
    CalculationFulcrumTarget,
} from '../api/calculation-standard-fulcrum'

export type CalculationFulcrumDraft = {
    target: CalculationFulcrumTarget
    plans: CalculationFulcrumDraftPlan[]
    lastGroup?: CalculationRouteGroup
    routeLoad?: CalculationRouteLoadPlan
}

/** Возвращает ветку дерева, которую целиком заменяет стандартный набор. */
export function calculationFulcrumGroup({
    fulcrumNo,
    direction,
}: CalculationFulcrumScope): CalculationRouteGroup {
    return direction ? {kind: 'direction', fulcrumNo, direction} : {kind: 'fulcrum', fulcrumNo}
}

/** Последовательно подставляет стандартные наборы в соответствующие ветки дерева. */
export function previewCalculationFulcrumItems(
    items: RouteItem[],
    plans: readonly CalculationFulcrumPlan[] = [],
    importedItems?: CalculationRouteLoadPlan['items'],
) {
    let nextId = -1
    const previewItem = (
        diagnosisConfig: CalculationRouteLoadPlan['items'][number]['diagnosisConfig'],
        sortOrder: number,
    ): RouteItem => ({
        id: nextId--,
        sortOrder,
        enabled: true,
        tagAddr: null,
        raw: {},
        measurementConfig: diagnosisConfig,
    })
    let result =
        importedItems?.map(({diagnosisConfig}, index) => previewItem(diagnosisConfig, index)) ??
        items
    for (const plan of plans) {
        const group = calculationFulcrumGroup(plan)
        result = result.filter((item) => !routeItemInGroup(item, group))
        for (const {diagnosisConfig} of plan.items)
            result.push(previewItem(diagnosisConfig, result.length))
    }
    return result
}
