import {Button} from '@/shared/ui/button'
import {Collapsible, CollapsibleContent} from '@/shared/ui/collapsible'

import {useRouteTree} from '../hooks/useRouteTree'
import type {CalculationRouteTarget} from '../model/editor-mutation'
import type {RouteTreeView} from '../model/tree-view'
import type {RouteItem} from '../model/types'
import {
    calculationItemDirection,
    routeItemDirection,
    routeItemFulcrum,
    type CalculationRouteGroup,
    type RouteGroup,
    type RouteMenuActions,
} from '../utils/route-tree-actions'
import {directionLabel, functionTreeLabel} from '../utils/utils'
import {RouteContextMenu, type WholeRouteDeleteAction} from './RouteContextMenu'
import {RouteFunctionRow} from './RouteFunctionRow'
import {RouteGroupRow} from './RouteGroupRow'

export function RouteFunctions({
    items,
    namePreviews,
    selectedId,
    selectedGroup,
    revealGroup,
    calculationGroups,
    restoredTree,
    context,
    sessionId,
    revealFunction,
    shouldRemember,
    select,
    selectGroup,
    selectRoot,
    rootLabel,
    itemLabel,
    actions,
    wholeRouteDelete,
    orderFulcrums,
    disableFunctionSelection,
    disableGroupSelection,
    draftItemId,
}: {
    items: RouteItem[]
    namePreviews?: ReadonlyMap<number, string>
    selectedId: number | null
    selectedGroup?: RouteTreeView['group']
    revealGroup: boolean
    calculationGroups?: {
        actions?: RouteMenuActions<CalculationRouteTarget>
        selectGroup: (group: CalculationRouteGroup) => void
    }
    restoredTree?: RouteTreeView
    context: Pick<RouteTreeView, 'uid' | 'routeId' | 'diagnostic'>
    sessionId: symbol | null
    revealFunction: boolean
    shouldRemember: boolean
    select: (id: number) => void
    selectGroup?: (group: RouteGroup) => void
    selectRoot?: () => void
    rootLabel?: string
    itemLabel?: (item: RouteItem) => string | undefined
    actions?: RouteMenuActions
    wholeRouteDelete?: WholeRouteDeleteAction
    orderFulcrums?: boolean
    disableFunctionSelection?: boolean
    disableGroupSelection?: boolean
    draftItemId?: number
}) {
    const {
        points,
        selectedPoint,
        selectedDirection,
        closedPoints,
        openDirections,
        setPointOpen,
        setDirectionOpen,
    } = useRouteTree({
        items,
        selectedId,
        selectedGroup,
        revealGroup,
        view: restoredTree,
        context,
        sessionId,
        revealFunction,
        shouldRemember,
        orderFulcrums,
    })
    return (
        <RouteContextMenu
            target={{kind: 'route'}}
            actions={actions}
            wholeRouteDelete={wholeRouteDelete}
        >
            <nav aria-label="Функции маршрута" className="font-ui min-h-24 min-w-0 pb-4 text-base">
                {rootLabel && (
                    <Button
                        type="button"
                        variant="ghost"
                        aria-current={selectedId === null && !selectedGroup ? 'true' : undefined}
                        className="hover:bg-accent-10 aria-[current=true]:bg-blue-20 aria-[current=true]:hover:bg-blue-20 flex h-9.25 w-full justify-start rounded-none px-3"
                        onClick={selectRoot}
                        disabled={disableGroupSelection}
                    >
                        <span className="truncate">{rootLabel}</span>
                    </Button>
                )}
                {!rootLabel && !items.length && (
                    <p className="text-ink-muted px-3 py-2">В маршруте пока нет функций.</p>
                )}
                {points.map(({point, directions}) => {
                    const fulcrumTarget = routeItemFulcrum(directions[0]?.items[0])
                    return (
                        <Collapsible
                            key={point}
                            open={!closedPoints.includes(point)}
                            onOpenChange={(open) => setPointOpen(point, open)}
                        >
                            <RouteContextMenu
                                target={fulcrumTarget}
                                actions={actions}
                                wholeRouteDelete={wholeRouteDelete}
                            >
                                <RouteGroupRow
                                    label={'Опора ' + point}
                                    open={!closedPoints.includes(point)}
                                    selected={
                                        selectedGroup?.kind === 'fulcrum' && selectedPoint === point
                                    }
                                    onChoose={
                                        fulcrumTarget && selectGroup && !disableGroupSelection
                                            ? () => selectGroup(fulcrumTarget)
                                            : undefined
                                    }
                                />
                            </RouteContextMenu>
                            <CollapsibleContent>
                                {directions.map((group) => {
                                    const directionTarget = routeItemDirection(group.items[0])
                                    const calculationTarget =
                                        !directionTarget && calculationGroups
                                            ? calculationItemDirection(group.items[0])
                                            : undefined
                                    const row = (
                                        <RouteGroupRow
                                            label={directionLabel(group.direction)}
                                            open={openDirections.includes(
                                                point + ':' + group.direction,
                                            )}
                                            selected={
                                                selectedId === null &&
                                                selectedDirection === point + ':' + group.direction
                                            }
                                            direction
                                            onChoose={
                                                disableGroupSelection
                                                    ? undefined
                                                    : directionTarget && selectGroup
                                                      ? () => selectGroup(directionTarget)
                                                      : calculationTarget && calculationGroups
                                                        ? () =>
                                                              calculationGroups.selectGroup(
                                                                  calculationTarget,
                                                              )
                                                        : undefined
                                            }
                                        />
                                    )
                                    return (
                                        <Collapsible
                                            key={group.direction}
                                            open={openDirections.includes(
                                                point + ':' + group.direction,
                                            )}
                                            onOpenChange={(open) =>
                                                setDirectionOpen(
                                                    point + ':' + group.direction,
                                                    open,
                                                )
                                            }
                                        >
                                            {calculationTarget ? (
                                                <RouteContextMenu
                                                    target={calculationTarget}
                                                    actions={calculationGroups?.actions}
                                                >
                                                    {row}
                                                </RouteContextMenu>
                                            ) : (
                                                <RouteContextMenu
                                                    target={directionTarget}
                                                    actions={actions}
                                                    wholeRouteDelete={wholeRouteDelete}
                                                >
                                                    {row}
                                                </RouteContextMenu>
                                            )}
                                            <CollapsibleContent>
                                                {group.items.map((item) => {
                                                    const label =
                                                        namePreviews?.get(item.id) ??
                                                        itemLabel?.(item) ??
                                                        functionTreeLabel(item, context.diagnostic)
                                                    return (
                                                        <RouteFunctionRow
                                                            key={item.id}
                                                            item={item}
                                                            label={label}
                                                            selected={selectedId === item.id}
                                                            disabled={disableFunctionSelection}
                                                            draft={item.id === draftItemId}
                                                            select={select}
                                                            actions={actions}
                                                            wholeRouteDelete={wholeRouteDelete}
                                                        />
                                                    )
                                                })}
                                            </CollapsibleContent>
                                        </Collapsible>
                                    )
                                })}
                            </CollapsibleContent>
                        </Collapsible>
                    )
                })}
            </nav>
        </RouteContextMenu>
    )
}
