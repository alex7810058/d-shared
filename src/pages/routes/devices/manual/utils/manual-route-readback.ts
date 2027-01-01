import type {MeasureRoute} from '../../../model/types'
import {fingerprint} from '../../../utils/utils'
import type {
    RouteFunctionDeviceCode,
    RouteFunctionRawRoute,
} from '../api/route-function-editor-repository'

/** Сверяет полный маршрут API с заголовком и функциями, доступными редактору. */
export function matchesDisplayedRoute(
    raw: RouteFunctionRawRoute,
    shown: MeasureRoute,
    code: RouteFunctionDeviceCode | 21,
) {
    return (
        raw.id === shown.id &&
        raw.uid === shown.uid &&
        raw.name === shown.name &&
        raw.routeTypeId === shown.routeTypeId &&
        raw.targetDeviceTypeCode === code &&
        shown.raw.targetDeviceTypeCode === code &&
        raw.items.length === shown.items.length &&
        raw.items.every((row, index) => {
            const item = shown.items[index]
            return (
                item &&
                row.id === item.id &&
                row.tagAddr === item.tagAddr &&
                row.enabled === item.enabled &&
                row.sortOrder === item.sortOrder &&
                fingerprint(row.measurementConfig) === fingerprint(item.measurementConfig)
            )
        })
    )
}
