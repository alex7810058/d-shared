import {Checkbox} from '@/shared/ui/checkbox'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import type {RouteInventoryResult} from '../model/route-exchange'
import {
    canDeleteStd3300Route,
    getStd3300InventoryRouteName,
    isStd3300NormalSlot,
} from '../utils/utils'

export function Std3300RouteInventory({
    inventory,
    selection,
}: {
    inventory: RouteInventoryResult
    selection?: {
        mode: 'delete' | 'receive'
        selected: ReadonlySet<number>
        onToggle: (number: number, checked: boolean) => void
    }
}) {
    const {device, routes, state} = inventory
    if (!routes) return null
    const routeCount = state === 'partial' ? '—' : routes.filter(({number}) => number >= 0).length

    return (
        <div className="flex min-h-0 flex-col gap-2">
            <dl className="grid shrink-0 grid-cols-[auto_1fr] gap-x-3 text-xs">
                <dt>Модель</dt>
                <dd>{device?.model ?? '—'}</dd>
                <dt>Заводской номер</dt>
                <dd>{device?.number ?? '—'}</dd>
                <dt>Версия программы</dt>
                <dd>{device?.programVersion ?? '—'}</dd>
                <dt>Всего маршрутов</dt>
                <dd>{routeCount}</dd>
            </dl>
            {routes.length > 0 && (
                <Table
                    aria-label="Маршруты в анализаторе"
                    className="text-xs"
                    containerClassName="min-h-24 overflow-auto rounded border"
                >
                    <TableHeader className="bg-gray-5 sticky top-0 z-10">
                        <TableRow>
                            {selection && (
                                <TableHead scope="col">
                                    <span className="sr-only">Выбор</span>
                                </TableHead>
                            )}
                            <TableHead scope="col">№</TableHead>
                            <TableHead scope="col">Маршрут</TableHead>
                            <TableHead scope="col">Всего точек</TableHead>
                            <TableHead scope="col">Измерено</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {routes.map((route) => {
                            const name = getStd3300InventoryRouteName(route)
                            const checked = selection?.selected.has(route.number) ?? false
                            return (
                                <TableRow
                                    key={`${route.kind}:${route.number}`}
                                    data-state={checked ? 'selected' : undefined}
                                >
                                    {selection && (
                                        <TableCell>
                                            {(selection.mode !== 'delete' ||
                                                isStd3300NormalSlot(route)) && (
                                                <Checkbox
                                                    aria-label={`Выбрать ${name || 'маршрут'} №${route.number}`}
                                                    checked={checked}
                                                    disabled={
                                                        state !== 'ready' ||
                                                        (selection.mode === 'delete'
                                                            ? !canDeleteStd3300Route(route)
                                                            : !route.routeInfoSemanticSha256)
                                                    }
                                                    onCheckedChange={(value) =>
                                                        selection.onToggle(
                                                            route.number,
                                                            value === true,
                                                        )
                                                    }
                                                />
                                            )}
                                        </TableCell>
                                    )}
                                    <TableCell>{route.number}</TableCell>
                                    <TableCell className="w-full wrap-break-word whitespace-normal">
                                        {name}
                                    </TableCell>
                                    <TableCell>{route.pointCount}</TableCell>
                                    <TableCell>{route.measuredPointCount ?? '?'}</TableCell>
                                </TableRow>
                            )
                        })}
                    </TableBody>
                </Table>
            )}
        </div>
    )
}
