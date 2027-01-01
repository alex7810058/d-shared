import {Trash2} from 'lucide-react'
import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import type {useFalconRouteDelete} from '../hooks/useFalconRouteDelete'

type Model = ReturnType<typeof useFalconRouteDelete>

export function FalconCollectDeleteDialog({model}: {model: Model}) {
    if (!model.opened) return null
    return <DeleteDialog model={model} />
}

function DeleteDialog({model}: {model: Model}) {
    const [selected, setSelected] = useState<string[]>([])
    const [confirming, setConfirming] = useState(false)
    const chosen = model.entries.filter(({routeLocation}) => selected.includes(routeLocation))
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !model.busy) model.close()
            }}
        >
            <DialogContent showCloseButton={false}>
                <DialogHeader>
                    <DialogTitle>Список маршрутов Falcon</DialogTitle>
                    <DialogDescription>Выберите маршруты для удаления.</DialogDescription>
                </DialogHeader>
                {model.loading ? (
                    <DataState tone="loading" title="Чтение каталога Falcon…" />
                ) : !model.entries.length ? (
                    <DataState title="В каталоге Falcon нет маршрутов" />
                ) : (
                    <div className="max-h-80 overflow-auto">
                        <Table aria-label="Список маршрутов Falcon">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>
                                        <span className="sr-only">Выбор</span>
                                    </TableHead>
                                    <TableHead>Маршрут</TableHead>
                                    <TableHead>Агрегатов</TableHead>
                                    <TableHead>Измерено</TableHead>
                                    <TableHead>Дата измерения</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {model.entries.map((entry) => (
                                    <TableRow
                                        key={entry.routeLocation}
                                        data-state={
                                            selected.includes(entry.routeLocation)
                                                ? 'selected'
                                                : undefined
                                        }
                                    >
                                        <TableCell>
                                            <Checkbox
                                                aria-label={`Выбрать ${entry.routeName} · ${entry.routeLocation}`}
                                                checked={selected.includes(entry.routeLocation)}
                                                disabled={model.busy}
                                                onCheckedChange={(checked) =>
                                                    setSelected((previous) =>
                                                        checked === true
                                                            ? [...previous, entry.routeLocation]
                                                            : previous.filter(
                                                                  (location) =>
                                                                      location !==
                                                                      entry.routeLocation,
                                                              ),
                                                    )
                                                }
                                            />
                                        </TableCell>
                                        <TableCell>
                                            {entry.routeName}
                                            <div className="text-ink-muted">
                                                {entry.routeLocation}
                                            </div>
                                        </TableCell>
                                        <TableCell>{entry.numberEquipments ?? '—'}</TableCell>
                                        <TableCell>
                                            {entry.percentageCompletion == null
                                                ? '—'
                                                : `${entry.percentageCompletion}%`}
                                        </TableCell>
                                        <TableCell>{entry.dateDisplay ?? '—'}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
                <DialogFooter>
                    <Button variant="outline" disabled={model.busy} onClick={model.close}>
                        Закрыть
                    </Button>
                    <Button
                        disabled={model.busy || !chosen.length}
                        aria-label="Удалить"
                        title="Удалить"
                        onClick={() => setConfirming(true)}
                    >
                        <Trash2 aria-hidden="true" />
                        Удалить
                    </Button>
                </DialogFooter>
                <Dialog open={confirming} onOpenChange={setConfirming}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Удалить маршруты?</DialogTitle>
                            <DialogDescription>
                                Будут удалены выбранные маршруты и все их измерения.
                            </DialogDescription>
                        </DialogHeader>
                        <ul className="list-inside list-disc text-sm">
                            {chosen.map((entry) => (
                                <li key={entry.routeLocation}>
                                    {entry.routeName} · {entry.routeLocation}
                                </li>
                            ))}
                        </ul>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setConfirming(false)}>
                                Отмена
                            </Button>
                            <Button
                                variant="destructive"
                                onClick={() => {
                                    setConfirming(false)
                                    model.execute(chosen.map(({routeLocation}) => routeLocation))
                                }}
                            >
                                Удалить
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </DialogContent>
        </Dialog>
    )
}
