import {Plus, Trash2} from 'lucide-react'
import {useId} from 'react'
import {createPortal} from 'react-dom'
import {Controller, useForm} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {SelectField} from '@/shared/ui/select-field'

import type {MeasureRoute} from '../../../model/types'
import {RouteActionButton} from '../../../ui/UnavailableRouteAction'
import {std3300NativeFilters, std3300NativeUpperFrequencies} from '../api/std3300-native-editor'
import {nativeAddModes, type NativeTopologyCommand} from '../api/std3300-native-topology'
import {useStd3300NativeTopology} from '../hooks/useStd3300NativeTopology'

const names = {
    WaveRms: 'СКЗ по волне',
    WavePeak: 'Пик по волне',
    WavePeakToPeak: 'Размах по волне',
    AbsoluteRms: 'СКЗ в абсолютной полосе',
    AbsolutePeak: 'Пик в абсолютной полосе',
    AbsolutePeakToPeak: 'Размах в абсолютной полосе',
}
const addFields = [
    {
        name: 'mode',
        label: 'Режим',
        options: nativeAddModes.map((value) => ({value, label: names[value]})),
    },
    {
        name: 'units',
        label: 'Единицы измерения',
        options: [
            {value: 'Acceleration', label: 'м/с²'},
            {value: 'Speed', label: 'мм/с'},
            {value: 'Micrometers', label: 'мкм'},
        ],
    },
    {
        name: 'filterFrequency',
        label: 'Нижняя частота диапазона',
        options: std3300NativeFilters.map((value) => ({
            value: String(value),
            label: value + ' Гц',
        })),
    },
    {
        name: 'upperFrequency',
        label: 'Верхняя частота диапазона',
        options: std3300NativeUpperFrequencies.map((value) => ({
            value: String(value),
            label: value + ' Гц',
        })),
    },
] satisfies {
    name: Exclude<keyof AddFields, 'operation'>
    label: string
    options: {value: string; label: string}[]
}[]

type AddFields = Extract<NativeTopologyCommand, {operation: 'Add'}>

/** Добавляет или удаляет нативный скаляр внутри сохранённой приборной точки. */
export function Std3300NativeTopology({
    route,
    itemId,
    ordinal,
    disabled,
    onActiveChange,
    onChanged,
    toolbarSlot,
}: {
    route: MeasureRoute
    itemId: number
    ordinal: number | undefined
    disabled: boolean
    onActiveChange: (value: boolean) => void
    onChanged: () => void
    toolbarSlot?: HTMLDivElement | null
}) {
    const addFormId = useId()
    const editor = useStd3300NativeTopology({
        route,
        itemId,
        ordinal,
        disabled,
        onActiveChange,
        onChanged,
    })
    const {busy, adding, setAdding, operation} = editor
    const {control, handleSubmit} = useForm<AddFields>({
        defaultValues: {
            operation: 'Add',
            mode: 'WaveRms',
            units: 'Speed',
            filterFrequency: 2,
            upperFrequency: 1000,
        },
    })
    if (!editor.visible) return null
    return (
        <div className="space-y-3">
            {editor.unsupported && (
                <p className="text-ink-muted text-sm">
                    Добавление и удаление скалярных параметров пока недоступны.
                </p>
            )}
            {editor.loadFailed && (
                <DataState
                    tone="error"
                    title="Не удалось загрузить возможности изменения состава параметров"
                    action={
                        <Button variant="outline" onClick={() => void editor.retryRead()}>
                            Повторить загрузку
                        </Button>
                    }
                />
            )}
            {editor.unsupportedFormat && (
                <p className="text-ink-muted text-sm">
                    В этом формате изменение состава параметров пока недоступно маршрута.
                </p>
            )}
            {editor.showToolbar &&
                toolbarSlot &&
                createPortal(
                    <div
                        role="toolbar"
                        aria-label="Состав нативных параметров"
                        className="flex h-13 shrink-0 items-center gap-1 px-3"
                    >
                        <RouteActionButton
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Добавить нативный скаляр"
                            title="Добавить нативный скаляр"
                            disabled={!editor.canAdd}
                            onClick={() => setAdding(true)}
                        >
                            <Plus />
                        </RouteActionButton>
                        <RouteActionButton
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Удалить нативный скаляр"
                            title="Удалить нативный скаляр"
                            disabled={!editor.canRemove}
                            onClick={() => void editor.prepareRemove()}
                        >
                            <Trash2 />
                        </RouteActionButton>
                    </div>,
                    toolbarSlot,
                )}
            {editor.hasRecovery && !busy && (
                <DataState
                    tone="partial"
                    title="Результат изменения состава требует проверки"
                    action={
                        <Button disabled={busy} onClick={() => void editor.verify()}>
                            Проверить состав параметров
                        </Button>
                    }
                />
            )}
            <Dialog open={adding} onOpenChange={(open) => !busy && setAdding(open)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Добавить нативный скаляр</DialogTitle>
                        <DialogDescription>
                            Новый параметр будет добавлен к выбранной приборной точке.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="@container space-y-3"
                        onSubmit={handleSubmit((fields) => void editor.prepareAdd(fields))}
                    >
                        {addFields.map(({name, label, options}) => (
                            <Controller
                                key={name}
                                control={control}
                                name={name}
                                render={({field}) => (
                                    <div className="grid min-w-0 items-center gap-x-4 gap-y-1 text-sm @md:grid-cols-[2fr_3fr]">
                                        <label htmlFor={addFormId + name}>{label}</label>
                                        <SelectField
                                            id={addFormId + name}
                                            className="w-full min-w-0"
                                            value={String(field.value)}
                                            disabled={busy}
                                            onValueChange={(value) =>
                                                field.onChange(
                                                    name === 'filterFrequency' ||
                                                        name === 'upperFrequency'
                                                        ? Number(value)
                                                        : value,
                                                )
                                            }
                                            options={options}
                                        />
                                    </div>
                                )}
                            />
                        ))}
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setAdding(false)}
                            >
                                Отмена
                            </Button>
                            <Button type="submit">Предпросмотр изменения</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
            <Dialog
                open={!!operation}
                onOpenChange={(open) => !open && !busy && editor.cancelPlan()}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Изменить состав параметров?</DialogTitle>
                        <DialogDescription>
                            {operation === 'Remove'
                                ? 'Будет удалён выбранный скаляр. Приборная точка останется в маршруте.'
                                : 'Будет добавлен один скаляр в выбранную приборную точку.'}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" disabled={busy} onClick={editor.cancelPlan}>
                            Отмена
                        </Button>
                        <Button
                            disabled={busy}
                            variant={operation === 'Remove' ? 'destructive' : 'default'}
                            onClick={() => void editor.confirm()}
                        >
                            Подтвердить
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
