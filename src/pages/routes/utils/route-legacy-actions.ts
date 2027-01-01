import type {EmptyRouteTarget} from '../api/empty-route-device-repository'
import {
    emptyRouteDevices,
    manualRouteDevices,
    std3300RouteDeviceCode,
    type RouteModel,
} from '../model/creation'
import type {MeasureRoute} from '../model/types'
import {hasAnalyzerMismatch, hasUndefinedRouteSource, savedRouteAnalyzers} from './route-selection'
import {unwrap} from './utils'

/** Сопоставляет выбранную модель с одним из четырёх редакторов маршрутов. */
export function analyzerRouteFamily(value: string | undefined): RouteModel['family'] {
    const key = value
        ?.toUpperCase()
        .replace(/[\s_\-/]/g, '')
        .replace(/^СТД/, 'STD')
        .replace(/^ФАЛЬКОН$/, 'FALCON')
    return key === 'STD500' || key === 'STD510' || key === 'STD3300' || key === 'FALCON'
        ? key
        : null
}

/** Определяет редактор сохранённого маршрута и допустимую цель преобразования. */
export function routeEditorDeviceState(route: MeasureRoute, selectedAnalyzer: string | undefined) {
    const target = route.raw.targetDeviceTypeCode
    const extension = route.raw.deviceExtension
    const selectable = route.id > 0
    const saved = savedRouteAnalyzers(route)
    const selected = analyzerRouteFamily(selectedAnalyzer)
    const selectedStd3300 = selected === 'STD3300'
    const conversionTarget: EmptyRouteTarget | null = selectedStd3300
        ? std3300RouteDeviceCode
        : selected
          ? emptyRouteDevices[selected].code
          : null
    const undefinedSource = hasUndefinedRouteSource(route)
    const mismatch =
        selectable &&
        route.items.length > 0 &&
        !!selectedAnalyzer &&
        hasAnalyzerMismatch(saved, selectedAnalyzer)
    const conversionNeeded =
        selectable &&
        (mismatch ||
            (conversionTarget !== null &&
                (undefinedSource || (!route.items.length && target !== conversionTarget))))
    const declaredStd3300 =
        target === std3300RouteDeviceCode || (target == null && extension?.kind === 'STD3300')
    const declaredStd500 = target === 21
    const declaredManual =
        target === manualRouteDevices.STD510.code || target === manualRouteDevices.FALCON.code
    const std3300 =
        selectable &&
        !declaredStd500 &&
        !declaredManual &&
        (declaredStd3300 || saved.some(({key}) => key === 'STD3300'))
    const std3300Native =
        std3300 &&
        (!!route.raw.deviceSnapshot ||
            route.items.some(({measurementConfig}) => {
                const body = unwrap(measurementConfig)?.body ?? measurementConfig
                return body.std3300Parameters != null
            }))
    const std3300Configured =
        extension?.kind === 'STD3300' && extension.contractVersion === 1 && !!extension.config

    let family: keyof typeof manualRouteDevices | null = null
    if (selectable && !declaredStd3300 && !declaredStd500) {
        if (target === manualRouteDevices.FALCON.code) family = 'FALCON'
        else if (
            target === manualRouteDevices.STD510.code ||
            saved.some(({key}) => key === 'STD510')
        )
            family = 'STD510'
        else if (
            route.items.some(
                ({measurementConfig}) =>
                    unwrap(measurementConfig)?.body.legacyDeviceTypeField ===
                    manualRouteDevices.FALCON.code,
            )
        )
            family = 'FALCON'
    }
    return {
        family,
        selectedStd3300,
        conversionTarget,
        conversionNeeded,
        undefinedSource,
        mismatch,
        std3300,
        std3300Native,
        std3300Configured,
        savedAnalyzerLabels: [...new Set(saved.map(({label}) => label))],
    }
}

/** Определяет семейство для создания другого вида маршрута того же прибора. */
export function routeCreationFamily(route: MeasureRoute | undefined): RouteModel['family'] {
    if (!route) return null
    const codes: Record<number, RouteModel['family']> = {
        16: 'FALCON',
        18: 'STD3300',
        21: 'STD500',
        22: 'STD510',
    }
    const declared = route.raw.targetDeviceTypeCode
    if (declared != null && codes[declared]) return codes[declared]!
    const key = savedRouteAnalyzers(route)[0]?.key
    return key === 'STD500' || key === 'STD510' || key === 'STD3300' || key === 'FALCON'
        ? key
        : null
}

/** Возвращает подпись семейства прибора для сообщений о серверном ограничении. */
export function routeFamilyLabel(family: string | null | undefined) {
    return family === 'FALCON'
        ? 'Falcon'
        : (family?.replace(/^STD/, 'СТД-') ?? 'выбранного прибора')
}

/** Объясняет недоступное формирование шаблона существующего маршрута. */
export function standardRouteServerMessage(route: MeasureRoute) {
    const family = routeCreationFamily(route)
    if (family === 'STD3300')
        return route.items.length
            ? 'Стандартный набор СТД-3300 доступен только при создании нового маршрута.'
            : 'Автоматическое заполнение этого маршрута СТД-3300 пока недоступно.'
    return (
        `Стандартный маршрут пока недоступен для прибора ${routeFamilyLabel(family)}. ` +
        'Функции можно добавлять и редактировать по одной.'
    )
}
