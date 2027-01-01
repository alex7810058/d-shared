import {Pencil, Plus, Trash2} from 'lucide-react'
import type {ReactNode} from 'react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'

import {Std500Operations} from '../devices/std500/ui/Std500Operations'
import type {useRouteEditor} from '../hooks/useRouteEditor'
import {RouteActionBar, RouteActionButton, type RouteGroupActions} from './UnavailableRouteAction'

export function RouteTools({
    model,
    contextAdd,
    groupActions,
    selectedAnalyzer,
    conversionAction,
    etalonLoad,
    removeStd500Function,
}: {
    model: ReturnType<typeof useRouteEditor>
    contextAdd?: ReactNode
    groupActions?: RouteGroupActions
    selectedAnalyzer: string
    conversionAction?: ReactNode
    etalonLoad?: ReactNode
    removeStd500Function: (itemId: number) => void
}) {
    const disabled =
        !!model.reason ||
        model.saving ||
        model.applyingStandard ||
        model.mutating ||
        model.formDirty
    return (
        <RouteActionBar
            label="Действия редактора"
            convert={conversionAction}
            etalonLoad={etalonLoad}
            hideEdit={model.std500}
            addFulcrum={
                model.std500 ? (
                    <RouteActionButton
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Добавить маршрут опоры"
                        title="Добавить маршрут опоры"
                        disabled={disabled}
                        onClick={() => model.serverEditor.command('add', {kind: 'route'})}
                    >
                        <Plus />
                    </RouteActionButton>
                ) : undefined
            }
            addFunction={contextAdd}
            groupActions={groupActions}
            edit={
                !model.std500 ? (
                    <Dialog>
                        <DialogTrigger asChild>
                            <RouteActionButton
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Переименовать маршрут"
                                title="Переименовать маршрут"
                                disabled={disabled}
                            >
                                <Pencil />
                            </RouteActionButton>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Название маршрута</DialogTitle>
                                <DialogDescription>
                                    Новое название будет записано вместе с остальными изменениями
                                    маршрута.
                                </DialogDescription>
                            </DialogHeader>
                            <label htmlFor="route-name" className="grid gap-2 text-sm">
                                Название маршрута
                                <Input id="route-name" disabled={disabled} {...model.nameField} />
                            </label>
                            <DialogFooter>
                                <DialogClose asChild>
                                    <Button>Готово</Button>
                                </DialogClose>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                ) : undefined
            }
            remove={
                <RouteActionButton
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Удалить функцию"
                    title="Удалить функцию"
                    disabled={
                        disabled || !model.item || (!model.std500 && model.draft.items.length < 2)
                    }
                    onClick={() =>
                        model.item &&
                        (model.std500
                            ? removeStd500Function(model.item.id)
                            : model.remove(model.item.id))
                    }
                >
                    <Trash2 />
                </RouteActionButton>
            }
            operations={
                model.std500 ? (
                    <Std500Operations
                        model={model}
                        selectedAnalyzer={selectedAnalyzer}
                        conversionAction={conversionAction}
                        etalonLoad={etalonLoad}
                    />
                ) : undefined
            }
        />
    )
}
