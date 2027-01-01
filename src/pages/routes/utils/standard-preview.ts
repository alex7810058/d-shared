import type {MeasureRoute} from '../model/types'
import {resolveAggregateFulcrums} from './fulcrum-numbering'
import {deviceTypes, unwrap} from './utils'

/** Получает номера опор для генерации маршрута. */
export function parseFulcrumNumbers(data: unknown, uid: number): number[] {
    return resolveAggregateFulcrums(data, uid).fulcrumNumbers
}

/** Сохраняет известное обозначение; не подставляет значение для новых определений. */
export function previewAggregateIdentity(route: MeasureRoute): string {
    const identities = new Set(
        route.items.flatMap((item) => {
            const config = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
            const identity = config.legacyAggregateIdentity
            return typeof identity === 'string' && identity.length ? [identity] : []
        }),
    )
    if (identities.size > 1)
        throw new Error('В маршруте разные обозначения агрегата. Стандартный маршрут не применён.')
    return [...identities][0] ?? route.editorAggregateIdentity ?? ''
}

/** Удерживает известное обозначение пустого определения при повторном чтении его DTO. */
export function preserveEmptyRouteIdentity(route: MeasureRoute, known: MeasureRoute): MeasureRoute {
    if (
        route.items.length ||
        route.editorAggregateIdentity !== undefined ||
        route.id !== known.id ||
        route.uid !== known.uid
    )
        return route
    const identity =
        known.editorAggregateIdentity ??
        (deviceTypes(known).includes('STD500') ? previewAggregateIdentity(known) : undefined)
    return identity === undefined ? route : {...route, editorAggregateIdentity: identity}
}

/** Создаёт только заголовок нового черновика; функции формирует сервер. */
export function emptyStd500Route(uid: number, routeTypeId: number): MeasureRoute {
    const raw = {
        id: -1,
        uid,
        routeTypeId,
        name: 'Основной маршрут СТД-500',
        routeContractVersion: 5 as const,
        targetDeviceTypeCode: 21,
        items: [],
    }
    return {...raw, raw}
}
