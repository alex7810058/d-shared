import {useState} from 'react'
import {toast} from 'sonner'

import type {RouteItem} from '../../../model/types'
import {routeItemInGroup, type CalculationRouteGroup} from '../../../utils/route-tree-actions'
import {
    copyCalculationSourceConfigs,
    type CalculationSourceConfigs,
} from '../api/calculation-standard-fulcrum'

type Clipboard = Partial<Record<CalculationRouteGroup['kind'], CalculationSourceConfigs>>
type ClipboardState = {
    sessionId: symbol
    uid: number
    routeId: number | null
    firstSavedId?: number
    clipboard: Clipboard
}

/** Хранит независимые снимки опоры и направления открытого расчётного маршрута. */
export function useCalculationGroupClipboard(
    sessionId: symbol | null,
    uid: number,
    routeId: number | null,
) {
    const [state, setState] = useState<ClipboardState>()
    const sameRoute =
        state?.sessionId === sessionId &&
        state.uid === uid &&
        (state.routeId === routeId || state.firstSavedId === routeId)
    if (state && !sameRoute) setState(undefined)
    else if (state && state.firstSavedId === routeId)
        setState({sessionId: state.sessionId, uid, routeId, clipboard: state.clipboard})
    const clipboard = sameRoute ? state.clipboard : undefined
    const kinds: CalculationRouteGroup['kind'][] = []
    if (clipboard?.fulcrum) kinds.push('fulcrum')
    if (clipboard?.direction) kinds.push('direction')

    function copy(group: CalculationRouteGroup, items: RouteItem[]) {
        if (!sessionId) return
        const configs = copyCalculationSourceConfigs(
            items
                .filter((item) => routeItemInGroup(item, group))
                .map(({measurementConfig}) => ({standard: measurementConfig.standard})),
        )
        setState({sessionId, uid, routeId, clipboard: {...clipboard, [group.kind]: configs}})
        if (!configs) toast.error('Не удалось скопировать функции выбранной ветки.')
    }

    function keepOnFirstSave(savedId: number) {
        if (sessionId && routeId === null && clipboard)
            setState({sessionId, uid, routeId, firstSavedId: savedId, clipboard})
    }

    return {
        copy,
        kinds,
        configsFor: (group: CalculationRouteGroup) => clipboard?.[group.kind],
        keepOnFirstSave,
    }
}
