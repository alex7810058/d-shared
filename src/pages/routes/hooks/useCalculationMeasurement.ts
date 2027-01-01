import {useQuery} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

import {routesRepository} from '../api/routes-repository'
import {calculationStandardFamily} from '../devices/std500/model/calculation-standard-family'
import {readStd510CalculationDraft} from '../devices/std510/model/std510-calculation'
import type {MeasureRoute, RouteOption} from '../model/types'
import {creationTemplate} from '../utils/creation-template'
import {routeCreationFamily} from '../utils/route-legacy-actions'
import {hasAnalyzerMismatch, savedRouteAnalyzers} from '../utils/route-selection'

function requiresMainForLegacyCalculation(family: string | null | undefined) {
    return family === 'STD500' || family === 'STD510'
}

function legacyCalculationFamily(route: MeasureRoute) {
    const draft = readStd510CalculationDraft(route)
    if (!draft) return undefined
    const families = new Set(
        draft.items.flatMap(({diagnosisConfig}) =>
            Object.values(diagnosisConfig).map(({deviceType}) => deviceType),
        ),
    )
    return families.size === 1 ? [...families][0] : undefined
}

/** Подбирает основной измерительный маршрут агрегата и разрешает чтение прежних расчётов. */
export function useCalculationMeasurement({
    uid,
    enabled,
    rememberedId,
    analyzerFamily,
    routes,
    selectedId,
    types,
}: {
    uid: number | null
    enabled: boolean
    rememberedId: number | null
    analyzerFamily: string | null
    routes: MeasureRoute[] | undefined
    selectedId: number | null
    types: RouteOption[] | undefined
}) {
    const measurements = useQuery({
        queryKey: queryKeys.routesEditor.list(uid, false),
        queryFn: () => routesRepository.getRoutes(uid!),
        enabled: enabled && uid !== null,
        retry: false,
    })
    const saved = measurements.data ?? []
    const remembered = saved.find(({id}) => id === rememberedId)
    const families = new Set(saved.map(routeCreationFamily))
    const fallbackFamily = families.size === 1 ? [...families][0] : null
    const family = routeCreationFamily(remembered) ?? analyzerFamily ?? fallbackFamily
    const mainTypes = types?.filter(({name}) => creationTemplate(name) === 'standard')
    const mainType = mainTypes?.length === 1 ? mainTypes[0]?.id : undefined
    const main = saved.filter((route) => {
        const sourceFamily = routeCreationFamily(route)
        return (
            route.id > 0 &&
            route.routeTypeId === mainType &&
            sourceFamily !== null &&
            (route.raw.targetDeviceTypeCode != null ||
                !hasAnalyzerMismatch(savedRouteAnalyzers(route), sourceFamily))
        )
    })
    const matchingMain = main.filter((route) => routeCreationFamily(route) === family)
    const candidates = matchingMain.length ? matchingMain : main
    const measurementId =
        main.find(({id}) => id === rememberedId)?.id ??
        (candidates.length === 1 ? candidates[0]!.id : null)
    let sourceMessage: string | undefined
    if (
        enabled &&
        measurements.isSuccess &&
        types &&
        (family || candidates.length > 1) &&
        measurementId === null
    ) {
        sourceMessage =
            mainType === undefined
                ? 'В справочнике не определён единственный вид «Основной».'
                : candidates.length > 1
                  ? 'Выберите нужный маршрут «Основной» во вкладке «Измерения».'
                  : 'Для расчёта нужен основной измерительный маршрут.'
    }

    function sourceFor(route: MeasureRoute) {
        return saved.find(({id}) => id === route.raw.measureRouteId)
    }

    function calculationSource(route: MeasureRoute) {
        const source = sourceFor(route)
        const family = calculationStandardFamily(route.raw) ?? legacyCalculationFamily(route)
        return {family, type: source?.routeTypeId ?? route.routeTypeId}
    }

    function readOnly(route: MeasureRoute | undefined) {
        if (!route || !enabled) return false
        const {family, type} = calculationSource(route)
        return (
            requiresMainForLegacyCalculation(family) &&
            (mainType === undefined || type !== mainType)
        )
    }

    const allowDiagnosticFallback = family === null && main.length === 0
    const linkedMeasurementId = measurementId ?? (allowDiagnosticFallback ? rememberedId : null)
    const available = routes?.filter(
        (route) =>
            !readOnly(route) &&
            (linkedMeasurementId !== null
                ? route.raw.measureRouteId === linkedMeasurementId
                : allowDiagnosticFallback),
    )
    const options = routes?.filter((route) => route.id === selectedId || !readOnly(route))
    const onlyOption = options?.length === 1 ? options[0] : undefined
    const onlyReadable =
        onlyOption &&
        enabled &&
        measurements.isSuccess &&
        types &&
        onlyOption.raw.measureRouteUnavailable !== true &&
        sourceFor(onlyOption)
            ? onlyOption
            : undefined
    return {
        onlyReadable,
        sourceFamilyFor: (route: MeasureRoute) => routeCreationFamily(sourceFor(route)),
        measurementId,
        sourceMessage,
        sourcePending: measurements.isPending,
        sourceError: measurements.isError,
        retrySource: measurements.refetch,
        linked: enabled && (measurements.isPending || !types) ? undefined : available,
        options,
        readOnly,
    }
}
