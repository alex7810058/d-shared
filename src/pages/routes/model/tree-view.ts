import type {CalculationRouteTarget} from './editor-mutation'

export interface RouteTreeView {
    uid: number
    routeId: number
    diagnostic: boolean
    functionId: number | null
    group?: Extract<CalculationRouteTarget, {kind: 'fulcrum' | 'direction'}>
    closedPoints: string[]
    openDirections: string[]
}

interface SavedRoutePosition {
    uid: number
    routeId: number
    functionId: number | null
}

let sessionState:
    | {
          id: symbol
          trees: Map<string, RouteTreeView>
          positions: Map<string, SavedRoutePosition>
      }
    | undefined

function routeState(sessionId: symbol) {
    if (sessionState?.id !== sessionId)
        sessionState = {id: sessionId, trees: new Map(), positions: new Map()}
    return sessionState
}

/** Возвращает раскрытие конкретного определения в текущей сессии. */
export function readRouteTreeView(
    sessionId: symbol,
    uid: number,
    routeId: number,
    diagnostic: boolean,
) {
    if (sessionState?.id === sessionId)
        return sessionState.trees.get(`${uid}:${routeId}:${diagnostic}`)
}

/** Запоминает раскрытие без записи в определение маршрута. */
export function rememberRouteTreeView(sessionId: symbol, view: RouteTreeView) {
    routeState(sessionId).trees.set(`${view.uid}:${view.routeId}:${view.diagnostic}`, view)
}

/** Возвращает постоянные ID, назначенные конкретной записи истории. */
export function readSavedRoutePosition(sessionId: symbol, locationKey: string) {
    if (sessionState?.id === sessionId) return sessionState.positions.get(locationKey)
}

/** Связывает постоянные ID с записью истории, с которой началось сохранение. */
export function rememberSavedRoutePosition(
    sessionId: symbol,
    locationKey: string,
    position: SavedRoutePosition,
) {
    routeState(sessionId).positions.set(locationKey, position)
}
