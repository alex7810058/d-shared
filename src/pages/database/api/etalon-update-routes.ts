import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {
    etalonRoutePositions,
    etalonRouteReadbackSchema,
    type CreatedRoute,
    type EtalonRoutesRead,
    type ExchangeRouteSelection,
    type RouteSelections,
    type RouteStage,
    type WorkingRoute,
    type WorkingRoutesRead,
} from '../model/etalon-update-routes'

/**
 * Показывает только известные соответствия. Порядок рабочего списка не определяет позицию.
 * При неполной или устаревшей карте оператор указывает соответствия вручную.
 */
export function knownRouteSelections(working?: WorkingRoutesRead): RouteSelections | undefined {
    if (!working?.workingRouteSlots) return
    const selections: RouteSelections = ['empty', 'empty', 'empty']
    const seen = new Set<number>()
    for (const {slot} of etalonRoutePositions) {
        const id = working.workingRouteSlots.find((entry) => entry.slot === slot)?.workingRouteId
        if (id === null) continue
        if (
            id === undefined ||
            seen.has(id) ||
            !working.routes.some((route) => route.id === id && route.deletedAt === null)
        )
            return
        seen.add(id)
        selections[slot] = String(id)
    }
    return selections
}

/** Читает сохранённые позиции эталона или список маршрутов рабочего агрегата. */
export async function readExchangeRoutes<Kind extends 'unit' | 'etalon'>(kind: Kind, id: number) {
    return diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.readEtalonRouteR15H, data: {kind, id}},
        (value) => {
            const result = etalonRouteReadbackSchema.parse(value)
            if (result.kind !== kind || result.id !== id)
                throw Error('Чтение вернуло маршруты другой записи.')
            if (
                result.kind === 'unit' &&
                (result.routes.some((route) => route.uid !== id) ||
                    new Set(result.routes.map((route) => route.id)).size !== result.routes.length)
            )
                throw Error('Сервер вернул недостоверный список рабочих маршрутов.')
            if (
                result.kind === 'etalon' &&
                result.initialized &&
                (etalonRoutePositions.some(
                    ({slot}) => result.modes.filter((mode) => mode.slot === slot).length !== 1,
                ) ||
                    result.modes.some((mode) =>
                        mode.routeId === null
                            ? mode.routeTypeId !== null || mode.itemCount !== 0
                            : mode.routeTypeId === null ||
                              result.modes.filter((entry) => entry.routeId === mode.routeId)
                                  .length !== 1,
                    ))
            )
                throw Error('Эталон не содержит три сохранённые позиции маршрутов.')
            return result as Extract<WorkingRoutesRead | EtalonRoutesRead, {kind: Kind}>
        },
    )
}

/** Проверяет, что серверный план построен по выбранным маршрутам и сохранённым позициям. */
export function checkRouteStage(selection: ExchangeRouteSelection, stage: RouteStage) {
    if (stage.beforeWorkingRoutesSha256 !== selection.working.routeSha256)
        throw Error('Маршруты агрегата изменились. Перечитайте позиции и обновите предпросмотр.')
    if (stage.skipReason) {
        if (
            selection.slots.some((entry) => 'sourceRouteId' in entry) ||
            stage.modeOperations.length !== 0 ||
            stage.wouldChangeCount !== 0
        )
            throw Error('Сервер вернул несовместимый план пропуска маршрутов.')
        return
    }

    let changed = 0
    for (const selected of selection.slots) {
        const source = stage.sourceModes.find((mode) => mode.slot === selected.slot)
        const operation = stage.modeOperations.find((entry) => entry.slot === selected.slot)
        const current = selection.etalon.modes.find((mode) => mode.slot === selected.slot)
        if (
            !source ||
            !operation ||
            operation.sourceRouteId !== source.sourceRouteId ||
            operation.sourceItemCount !== source.sourceItemCount
        )
            throw Error('Сервер вернул неполный план маршрутов.')

        if ('sourceRouteId' in selected) {
            const route = selection.working.routes.find(
                (candidate) => candidate.id === selected.sourceRouteId,
            )
            if (
                source.sourceRouteId !== selected.sourceRouteId ||
                source.sourceRouteTypeId !== (route?.routeTypeId ?? null) ||
                source.sourceItemCount !== (route?.items.length ?? 0) ||
                operation.routeTypeId !== source.sourceRouteTypeId ||
                operation.action !== (route ? 'capture' : 'empty')
            )
                throw Error('Серверный план расходится с выбранными маршрутами агрегата.')
            continue
        }

        if (!current) throw Error('В эталоне нет выбранной позиции маршрута.')
        const target = selected.targetRouteId
        const allowedAction =
            current.routeId === null
                ? target === null
                    ? operation.action === 'no-op'
                    : selected.confirmEmptySourceClear && operation.action === 'archive'
                : Boolean(operation.resultSha256) &&
                  (operation.action === 'replace-archive-prior' ||
                      (target !== null && operation.action === 'no-op'))
        if (
            !allowedAction ||
            source.sourceRouteId !== current.routeId ||
            source.sourceRouteTypeId !== current.routeTypeId ||
            source.sourceItemCount !== current.itemCount ||
            operation.targetRouteId !== target ||
            operation.routeTypeId !== selected.routeTypeId ||
            (operation.action === 'no-op' &&
                target !== null &&
                selection.working.routes.find((entry) => entry.id === target)
                    ?.routeContentSha256 !== operation.resultSha256)
        )
            throw Error('Серверный план расходится с выбранными позициями эталона.')
        changed += Number(operation.action !== 'no-op')
    }
    const reverse = selection.slots.some((entry) => 'sourceRouteId' in entry)
    if (reverse ? stage.wouldChangeCount > 1 : stage.wouldChangeCount !== changed)
        throw Error('Сервер вернул неверное число изменений маршрутов.')
}

function routeHasBinding(route: WorkingRoute) {
    return (
        route.hadDeviceSnapshot ||
        route.hasExternalDeviceBinding ||
        route.items.some((item) => item.hadDeviceBinding)
    )
}

function sameWorkingRoute(current: WorkingRoute | undefined, previous: WorkingRoute) {
    return (
        current &&
        current.routeContentSha256 === previous.routeContentSha256 &&
        current.hadDeviceSnapshot === previous.hadDeviceSnapshot &&
        current.hasExternalDeviceBinding === previous.hasExternalDeviceBinding &&
        current.externalDeviceBindingSha256 === previous.externalDeviceBindingSha256 &&
        current.items.length === previous.items.length &&
        current.items.every(
            (item, index) =>
                item.id === previous.items[index]?.id &&
                item.hadDeviceBinding === previous.items[index]?.hadDeviceBinding,
        )
    )
}

function verifyWorkingRoutes(
    working: WorkingRoutesRead,
    selection: ExchangeRouteSelection,
    stage: RouteStage,
    created?: CreatedRoute[],
) {
    const before = new Map(selection.working.routes.map((route) => [route.id, route]))
    const after = new Map(working.routes.map((route) => [route.id, route]))
    const archived = new Set(
        stage.modeOperations.flatMap(({action, targetRouteId}) =>
            (action === 'archive' || action === 'replace-archive-prior') && targetRouteId != null
                ? [targetRouteId]
                : [],
        ),
    )
    const consistent = [...before].every(([id, previous]) => {
        const current = after.get(id)
        return (
            current &&
            sameWorkingRoute(current, previous) &&
            (archived.has(id)
                ? current.deletedAt !== null
                : current.deletedAt === previous.deletedAt)
        )
    })
    const newRoutes = working.routes.filter((route) => !before.has(route.id))
    const insertions = stage.modeOperations.filter((op) => op.action === 'replace-archive-prior')
    const matchedIds = new Set<number>()
    const positions = stage.modeOperations.map((op) => {
        if (op.action === 'archive') {
            const current = op.targetRouteId == null ? undefined : after.get(op.targetRouteId)
            return {slot: op.slot, route: current?.deletedAt ? null : current}
        }
        if (op.action === 'no-op')
            return {
                slot: op.slot,
                route: op.targetRouteId == null ? null : after.get(op.targetRouteId),
            }
        const expected = created?.find((entry) => entry.slot === op.slot)
        const candidates = newRoutes.filter(
            (route) =>
                route.routeContentSha256 === op.resultSha256 &&
                route.deletedAt === null &&
                !routeHasBinding(route) &&
                (!created ||
                    (route.id === expected?.newRouteId &&
                        expected.priorRouteId === op.targetRouteId)),
        )
        const route = candidates.length === 1 ? candidates[0] : undefined
        if (route && !matchedIds.has(route.id)) {
            matchedIds.add(route.id)
            return {slot: op.slot, route}
        }
        return {slot: op.slot, route: undefined}
    })
    const savedSlots = knownRouteSelections(working)
    const slotsMatch =
        stage.wouldChangeCount === 0 ||
        positions.every(
            ({slot, route}) =>
                route !== undefined &&
                savedSlots?.[slot] === (route === null ? 'empty' : String(route.id)),
        )
    return {
        matches:
            slotsMatch &&
            consistent &&
            matchedIds.size === insertions.length &&
            newRoutes.length === insertions.length &&
            (!created || created.length === insertions.length),
        changed: working.routeSha256 !== selection.working.routeSha256,
        revision: undefined,
        positions: positions.map(({slot, route}) => ({
            slot,
            id: route === undefined ? undefined : (route?.id ?? null),
            name: route?.name,
        })),
    }
}

/** Сверяет состояние и привязки в независимом чтении после применения маршрутов. */
export async function verifyExchangeRoutes(
    selection: ExchangeRouteSelection,
    stage: RouteStage,
    reverse: boolean,
    created?: CreatedRoute[],
) {
    const [working, etalon] = await Promise.all([
        readExchangeRoutes('unit', selection.working.id),
        reverse ? readExchangeRoutes('etalon', selection.etalon.id) : undefined,
    ])
    if (!etalon) return verifyWorkingRoutes(working, selection, stage, created)
    return {
        matches:
            etalon.routeSha256 === stage.sourceRoutesSha256 &&
            etalon.sourceUnitId === working.id &&
            working.routeSha256 === selection.working.routeSha256 &&
            etalon.unassignedRoutesCount === selection.etalon.unassignedRoutesCount &&
            etalon.unassignedRoutesSha256 === selection.etalon.unassignedRoutesSha256 &&
            etalon.initialized &&
            stage.sourceModes.every((source) =>
                etalon.modes.some(
                    (mode) =>
                        mode.slot === source.slot &&
                        mode.routeId === source.sourceRouteId &&
                        mode.routeTypeId === source.sourceRouteTypeId &&
                        mode.itemCount === source.sourceItemCount,
                ),
            ),
        changed:
            etalon.routeSha256 !== selection.etalon.routeSha256 ||
            etalon.sourceUnitId !== selection.etalon.sourceUnitId,
        revision: etalon.revision,
        positions: etalon.modes.map((mode) => ({
            slot: mode.slot,
            id: mode.routeId,
            name: mode.name,
        })),
    }
}
