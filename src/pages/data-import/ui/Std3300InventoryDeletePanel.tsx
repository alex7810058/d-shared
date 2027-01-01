import {Trash2} from 'lucide-react'
import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'

import type {RouteInventoryResult} from '../model/route-exchange'
import {getStd3300DeletionRoutes} from '../utils/utils'
import {Std3300RouteInventory} from './Std3300RouteInventory'

const deleteLabel = 'Удалить выбранные маршруты'

/** Показывает каталог СТД-3300 и общее подтверждение удаления заданий с измерениями. */
export function Std3300InventoryDeletePanel({
    inventory,
    onDelete,
}: {
    inventory: RouteInventoryResult
    onDelete: (numbers: ReadonlySet<number>) => void
}) {
    const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set())
    const [confirming, setConfirming] = useState(false)
    const routes = getStd3300DeletionRoutes(inventory, selected)
    return (
        <div className="flex min-h-0 flex-col gap-2">
            <Dialog open={confirming} onOpenChange={setConfirming}>
                <DialogTrigger asChild>
                    <Button
                        variant="outline"
                        size="sm"
                        className="shrink-0 self-start"
                        title={deleteLabel}
                        aria-label={deleteLabel}
                        disabled={!routes.length}
                    >
                        <Trash2 aria-hidden="true" />
                        {deleteLabel}
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Удалить маршруты из анализатора?</DialogTitle>
                        <DialogDescription>
                            Из памяти СТД-3300 будут удалены выбранные маршруты и все их измерения.
                        </DialogDescription>
                    </DialogHeader>
                    <ul className="max-h-52 list-inside list-disc overflow-y-auto text-sm">
                        {routes.map(({number, name}) => (
                            <li key={number}>
                                №{number} {name}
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
                                onDelete(selected)
                            }}
                        >
                            Удалить
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <Std3300RouteInventory
                inventory={inventory}
                selection={{
                    mode: 'delete',
                    selected,
                    onToggle(number, checked) {
                        setSelected((previous) => {
                            const next = new Set(previous)
                            if (checked) next.add(number)
                            else next.delete(number)
                            return next
                        })
                    },
                }}
            />
        </div>
    )
}
