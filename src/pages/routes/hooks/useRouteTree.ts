import {useEffect, useState} from 'react'

import {useSessionStore} from '@/entities/session'

import {rememberRouteTreeView, type RouteTreeView} from '../model/tree-view'
import type {RouteItem} from '../model/types'
import {groupItems, routeTreePoints} from '../utils/utils'

type TreeContext = Pick<RouteTreeView, 'uid' | 'routeId' | 'diagnostic'>

/** Управляет раскрытием дерева и запоминает его для возврата к определению. */
export function useRouteTree({
    items,
    view,
    context,
    sessionId,
    selectedId,
    selectedGroup,
    revealGroup,
    revealFunction,
    shouldRemember,
    orderFulcrums,
}: {
    items: RouteItem[]
    view?: RouteTreeView
    context: TreeContext
    sessionId: symbol | null
    selectedId: number | null
    selectedGroup?: RouteTreeView['group']
    revealGroup: boolean
    revealFunction: boolean
    shouldRemember: boolean
    orderFulcrums?: boolean
}) {
    const groups = groupItems(items)
    const points = routeTreePoints(groups, orderFulcrums)
    const itemGroup = groups.find((group) => group.items.some((item) => item.id === selectedId))
    const selectedPoint = itemGroup?.point ?? (selectedGroup && String(selectedGroup.fulcrumNo))
    const selectedDirection = itemGroup
        ? itemGroup.point + ':' + itemGroup.direction
        : selectedGroup?.kind === 'direction'
          ? selectedGroup.fulcrumNo + ':' + selectedGroup.direction
          : undefined
    const reveal = !view || revealFunction
    const [closedPoints, setClosedPoints] = useState(() =>
        (view?.closedPoints ?? []).filter((point) => !reveal || point !== selectedPoint),
    )
    const [openDirections, setOpenDirections] = useState(() => {
        const open = view?.openDirections ?? []
        return reveal && selectedDirection && !open.includes(selectedDirection)
            ? [...open, selectedDirection]
            : open
    })
    const [lastSelection, setLastSelection] = useState({
        selectedId,
        selectedPoint,
        selectedDirection,
    })
    if (
        lastSelection.selectedId !== selectedId ||
        lastSelection.selectedPoint !== selectedPoint ||
        lastSelection.selectedDirection !== selectedDirection
    ) {
        setLastSelection({selectedId, selectedPoint, selectedDirection})
        if (selectedId !== null || revealGroup) {
            if (selectedPoint !== undefined)
                setClosedPoints((closed) => closed.filter((point) => point !== selectedPoint))
            if (selectedDirection !== undefined)
                setOpenDirections((open) =>
                    open.includes(selectedDirection) ? open : [...open, selectedDirection],
                )
        }
    }

    const {uid, routeId, diagnostic} = context
    useEffect(() => {
        if (sessionId && shouldRemember && useSessionStore.getState().sessionId === sessionId)
            rememberRouteTreeView(sessionId, {
                uid,
                routeId,
                diagnostic,
                functionId: selectedId,
                group: selectedGroup,
                closedPoints,
                openDirections,
            })
    }, [
        sessionId,
        shouldRemember,
        uid,
        routeId,
        diagnostic,
        selectedId,
        selectedGroup,
        closedPoints,
        openDirections,
    ])

    return {
        points,
        selectedPoint,
        selectedDirection,
        closedPoints,
        openDirections,
        setPointOpen: (point: string, open: boolean) =>
            setClosedPoints((closed) =>
                open ? closed.filter((value) => value !== point) : [...closed, point],
            ),
        setDirectionOpen: (key: string, open: boolean) =>
            setOpenDirections((directions) =>
                open ? [...directions, key] : directions.filter((value) => value !== key),
            ),
    }
}
