import type {MeasureRoute, RouteItem} from '../../../model/types'
import {unwrap} from '../../../utils/utils'

const shortDirections: Record<string, string> = {Horz: 'h', Vert: 'v', Axial: 'a'}
const directionCodes: Record<string, number> = {Vert: 0, Horz: 1, Axial: 2}

/** Вычисляет PointName по правилам CStdPointsColl::CreatePoints и CAcsMode::strDirection. */
export function std3300AnalyzerName(
    point: {
        id?: number
        fulcrumNo: unknown
        direction: unknown
        inputKind: unknown
        legacyDirectionField?: unknown
    },
    usedChannels: unknown,
    routeItems: readonly RouteItem[] = [],
): string | undefined {
    const {fulcrumNo, direction, inputKind} = point
    if (typeof fulcrumNo !== 'number' || typeof direction !== 'string') return undefined
    const letter = shortDirections[direction]
    if (!Number.isInteger(fulcrumNo) || fulcrumNo < 1 || !letter) return undefined
    if (inputKind !== 'Signal' && inputKind !== 'Scalar') return undefined
    if (usedChannels === 2) {
        if (direction === 'Horz') return undefined
        if (direction === 'Vert') return `Опора№${fulcrumNo}:v+h`
    }
    let legacyDirection = point.legacyDirectionField
    if (inputKind === 'Scalar') {
        // Скаляр использует первую точку сигнала группы или создаёт свою без индекса датчика.
        const signals = routeItems
            .filter(({enabled, id}) => enabled && id !== point.id)
            .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
        legacyDirection = undefined
        for (const item of signals) {
            const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
            if (
                body.inputKind !== 'Signal' ||
                body.fulcrumNo !== fulcrumNo ||
                body.direction !== direction
            )
                continue
            legacyDirection = body.legacyDirectionField
            break
        }
    }
    const sensorIndex = typeof legacyDirection === 'number' ? legacyDirection >> 5 : 0
    return `Опора№${fulcrumNo}:${letter}${sensorIndex > 0 ? sensorIndex + 1 : ''}`
}
function nativePoint(sourcePointNumber: number, pointPayloadBase64: string) {
    const bytes = Uint8Array.from(atob(pointPayloadBase64), (char) => char.charCodeAt(0))
    const view = new DataView(bytes.buffer)
    if (bytes.length !== 416 || view.getUint16(0, true) !== sourcePointNumber) return undefined
    // SPoint::PointName и Direction[2] в упакованной структуре StdType.h.
    const encodedName = bytes.subarray(172, 212)
    const zero = encodedName.indexOf(0)
    const name = new TextDecoder('windows-1251').decode(
        zero < 0 ? encodedName : encodedName.subarray(0, zero),
    )
    const marker = name.includes('№') ? name.indexOf('№') : name.indexOf(' ')
    const colon = name.indexOf(':')
    const fulcrumNo =
        marker >= 0 && colon > marker
            ? Number(/^\s*\d+/u.exec(name.slice(marker + 1, colon))?.[0])
            : NaN
    const directions = [view.getInt16(372, true)]
    if (view.getUint16(4, true) !== 0) directions.push(view.getInt16(374, true))
    return {fulcrumNo, directions, name}
}

function itemPointAddress(item: RouteItem) {
    const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
    const direction =
        typeof body.direction === 'string' ? directionCodes[body.direction] : undefined
    return {fulcrumNo: body.fulcrumNo, direction}
}

/** Читает PointName из точки, соответствующей функции в сохранённом снимке. */
export function std3300SnapshotAnalyzerName(
    route: MeasureRoute,
    item: RouteItem,
): string | undefined {
    const snapshot = route.raw.deviceSnapshot
    const points = snapshot?.points
    const {fulcrumNo, direction} = itemPointAddress(item)
    if (snapshot?.deviceType?.toUpperCase() !== 'STD3300' || !points || direction === undefined)
        return undefined
    try {
        const decoded: NonNullable<ReturnType<typeof nativePoint>>[] = []
        const candidates = new Set<string>()
        for (const source of points) {
            if (source.sourcePointNumber === undefined || !source.pointPayloadBase64)
                return undefined
            const point = nativePoint(source.sourcePointNumber, source.pointPayloadBase64)
            if (!point) return undefined
            decoded.push(point)
            if (point.name && point.fulcrumNo === fulcrumNo && point.directions.includes(direction))
                candidates.add(point.name)
        }
        // При импорте API принимает точки снимка в порядке функций, а при чтении
        // сортирует функции. Используем позицию, если порядок согласуется с адресами.
        if (decoded.length === route.items.length) {
            const ordered = [...route.items].sort((a, b) => a.sortOrder - b.sortOrder)
            const position = ordered.findIndex(({id}) => id === item.id)
            if (
                position >= 0 &&
                new Set(ordered.map(({sortOrder}) => sortOrder)).size === ordered.length &&
                ordered.every((row, index) => {
                    const address = itemPointAddress(index === position ? item : row)
                    const point = decoded[index]!
                    return (
                        address.direction !== undefined &&
                        point.directions.includes(address.direction) &&
                        (Number.isNaN(point.fulcrumNo) || point.fulcrumNo === address.fulcrumNo)
                    )
                })
            )
                return decoded[position]?.name || undefined
        }
        return candidates.size === 1 ? candidates.values().next().value : undefined
    } catch {
        return undefined
    }
}

/** Получает число каналов из заголовка редактора, включая ранее сохранённые маршруты. */
export function std3300RouteUsedChannels(route: MeasureRoute): number | undefined {
    const configured = route.raw.deviceExtension?.config?.usedChannels
    if (configured === 1 || configured === 2) return configured
    const editor = route.raw.std3300Editor
    if (editor && typeof editor === 'object' && !Array.isArray(editor)) {
        const {usedChannels} = editor
        if (usedChannels === 1 || usedChannels === 2) return usedChannels
    }
    return undefined
}
