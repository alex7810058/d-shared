import {List, Trash2} from 'lucide-react'

import {useHierarchyNames} from '@/entities/application-settings'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {RouteTaskModel} from '../hooks/useRouteTask'

export function RouteTaskEntries({task, selectedId}: {task: RouteTaskModel; selectedId?: string}) {
    const {unit} = useHierarchyNames()
    return (
        <section className="mt-5" aria-label="Состав маршрута">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-medium">
                <List aria-hidden="true" className="text-icon-action size-5" />
                Состав маршрута
                <span className="text-ink-muted ml-auto text-xs" aria-live="polite">
                    Строк: {task.entries.length}
                </span>
            </h3>
            {!task.entries.length ? (
                <DataState title="Маршруты агрегатов ещё не добавлены" />
            ) : (
                <ScrollArea className="bg-gray-5/50 rounded border" orientation="horizontal">
                    <table className="w-full text-left text-sm" aria-label="Состав маршрута">
                        <thead className="bg-gray-5">
                            <tr>
                                <th scope="col" className="p-2 font-medium">
                                    {unit} / маршрут
                                </th>
                                <th scope="col" className="p-2 font-medium">
                                    Функций / точек
                                </th>
                                <th scope="col" className="p-2">
                                    <span className="sr-only">Действия</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {task.entries.map((entry, index) => (
                                <tr
                                    key={entry.id}
                                    tabIndex={entry.kind === 'contour' ? undefined : 0}
                                    aria-selected={
                                        entry.kind === 'contour'
                                            ? undefined
                                            : selectedId === entry.id
                                    }
                                    onClick={() => {
                                        if (entry.kind !== 'contour') task.edit(index)
                                    }}
                                    onKeyDown={(event) => {
                                        if (
                                            entry.kind !== 'contour' &&
                                            event.target === event.currentTarget &&
                                            (event.key === 'Enter' || event.key === ' ')
                                        ) {
                                            event.preventDefault()
                                            task.edit(index)
                                        }
                                    }}
                                    className={cn(
                                        'border-gray-10 border-t',
                                        entry.id === selectedId
                                            ? 'bg-blue-20 hover:bg-blue-20'
                                            : 'hover:bg-accent-10',
                                    )}
                                >
                                    <td className="p-2 wrap-break-word">
                                        <p className="font-medium">{entry.unitName}</p>
                                        <p className="text-ink-muted mt-1 text-xs">
                                            <span>{entry.typeName}</span> ·{' '}
                                            <span>{entry.routeName}</span>
                                        </p>
                                    </td>
                                    <td className="p-2 align-top">{entry.functionCount}</td>
                                    <td className="p-2 align-top">
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={`Удалить из маршрута: ${entry.unitName}, ${entry.routeName}`}
                                            onClick={(event) => {
                                                event.stopPropagation()
                                                task.remove(index)
                                            }}
                                        >
                                            <Trash2 aria-hidden="true" />
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </ScrollArea>
            )}
        </section>
    )
}
