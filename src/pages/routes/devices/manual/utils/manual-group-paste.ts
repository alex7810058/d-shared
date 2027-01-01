import type {JsonObject, RouteItem} from '../../../model/types'
import type {RouteGroup} from '../../../utils/route-tree-actions'
import {fingerprint} from '../../../utils/utils'
import type {
    RouteFunctionDeviceCode,
    RouteFunctionGroupPaste,
    RouteFunctionPlan,
    RouteFunctionRawRoute,
} from '../api/route-function-editor-repository'

type PasteRow = JsonObject | Pick<RouteItem, 'measurementConfig'>
type RawItem = RouteFunctionRawRoute['items'][number]
type GroupAddress = Pick<RouteGroup, 'fulcrumNo'> & {direction?: string}

function standard(row: PasteRow) {
    const config = row.measurementConfig
    const body = config && typeof config === 'object' && !Array.isArray(config) && config.standard
    return body && typeof body === 'object' && !Array.isArray(body) ? body : undefined
}

/** Сверяет формат и тип функций с контрактом вставки G3.C2. */
export function canPasteManualGroup(
    items: readonly PasteRow[],
    device: RouteFunctionDeviceCode,
    fromClipboard = false,
) {
    return items.every((item) => {
        const c = standard(item)
        return (
            c?.legacyDeviceTypeField === device &&
            (!fromClipboard || c.deviceType === (device === 16 ? 'Falcon' : 'STD510'))
        )
    })
}

/** Выбирает сохранённые строки указанной ветки из полного определения маршрута. */
export function getManualGroupItems(items: RawItem[], group: GroupAddress) {
    return items.filter((item) => {
        const body = standard(item)
        return (
            body?.fulcrumNo === group.fulcrumNo &&
            (group.direction === undefined || body.direction === group.direction)
        )
    })
}

/** Проверяет заменяемые идентификаторы, неизменность соседей и адреса всех вставляемых строк. */
export function verifyManualPastePlan(
    source: RouteFunctionRawRoute,
    plan: RouteFunctionPlan,
    mutation: RouteFunctionGroupPaste,
) {
    const target =
        mutation.action === 'paste-direction'
            ? {fulcrumNo: mutation.fulcrumNo, direction: mutation.direction}
            : {fulcrumNo: mutation.fulcrumNo}
    const replaced =
        mutation.collisionAction === 'replace' ? getManualGroupItems(source.items, target) : []
    const removed = new Set(replaced.map(({id}) => id))
    const planned = plan.plannedMeasureRoute
    const retained = source.items.filter(({id}) => !removed.has(id))
    const appended = planned.items.filter(({id}) => id < 0)
    if (
        planned.name !== source.name ||
        planned.routeTypeId !== source.routeTypeId ||
        fingerprint([...removed].sort((a, b) => a - b)) !==
            fingerprint([...plan.removedItemIds].sort((a, b) => a - b)) ||
        fingerprint(planned.items.filter(({id}) => id > 0)) !== fingerprint(retained) ||
        getManualGroupItems(appended, target).length !== appended.length ||
        (mutation.action === 'paste-fulcrum' &&
            appended.some(
                (item, index) =>
                    standard(item)?.direction !==
                    standard(mutation.clipboardItems[index]!)?.direction,
            ))
    )
        throw new Error('Предпросмотр не соответствует выбранной группе. Обновите маршрут.')
}
