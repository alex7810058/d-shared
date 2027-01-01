import {ru} from 'date-fns/locale'
import {useId, useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Calendar} from '@/shared/ui/calendar'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'
import {Select, SelectTrigger, SelectValue, SelectContent, SelectItem} from '@/shared/ui/select'

import type {RepairDates} from '../api/block-repairs'
import {useRepairDates, useRepairDraft} from '../hooks/useRepairDates'

export function RepairDateDialog({
    uid,
    disabled,
    onSaved,
}: {
    uid: number
    disabled: boolean
    onSaved: () => void
}) {
    const {open, setOpen, query, save} = useRepairDates(uid, onSaved)
    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!save.isPending) setOpen(next)
            }}
        >
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    className="border-gray-30 text-gray-70 rounded px-2 font-normal"
                >
                    Дата проведения последнего ремонта
                </Button>
            </DialogTrigger>
            <DialogContent
                aria-describedby={undefined}
                className="max-h-[95vh] overflow-y-auto sm:max-w-sm"
                showCloseButton={!save.isPending}
            >
                <DialogHeader>
                    <DialogTitle>Дата проведения последнего ремонта</DialogTitle>
                </DialogHeader>
                {query.isFetching || query.isPending ? (
                    <DataState tone="loading" title="Загрузка дат ремонта" />
                ) : query.isError ? (
                    <DataState tone="error" title="Не удалось загрузить даты ремонта" />
                ) : !query.data.blocks.length ? (
                    <DataState title="У агрегата нет блоков" />
                ) : (
                    <RepairForm
                        source={query.data}
                        busy={save.isPending}
                        cancel={() => setOpen(false)}
                        submit={(changes) => save.mutate({source: query.data, changes})}
                    />
                )}
            </DialogContent>
        </Dialog>
    )
}

function RepairForm({
    source,
    busy,
    cancel,
    submit,
}: {
    source: RepairDates
    busy: boolean
    cancel: () => void
    submit: (changes: ReadonlyMap<string, string | null>) => void
}) {
    const blockModeId = useId()
    const [year] = useState(() => new Date().getFullYear())
    const {selectedId, selectBlock, toggleBlocks, date, choose, canSave, changes, handleSubmit} =
        useRepairDraft(source)
    return (
        <>
            <label htmlFor={blockModeId} className="flex items-center gap-2 text-sm">
                <Checkbox
                    id={blockModeId}
                    checked={!!selectedId}
                    disabled={busy}
                    onCheckedChange={(v) => toggleBlocks(v === true)}
                />
                Задать поблочно
            </label>
            <Select
                disabled={!selectedId || busy}
                value={selectedId ?? ''}
                onValueChange={selectBlock}
            >
                <SelectTrigger aria-label="Блок агрегата" className="w-full">
                    <SelectValue placeholder="Для всего агрегата" />
                </SelectTrigger>
                <SelectContent>
                    {source.blocks.map(({blockId, blockName}, i) => (
                        <SelectItem key={blockId} value={blockId}>
                            {i + 1}. {blockName}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <Calendar
                key={selectedId ?? ''}
                className="mx-auto [--cell-size:2rem]"
                mode="single"
                required
                locale={ru}
                captionLayout="dropdown"
                startMonth={date && date.getFullYear() < year - 100 ? date : undefined}
                endMonth={date && date.getFullYear() > year ? date : undefined}
                defaultMonth={date}
                selected={date}
                onSelect={choose}
                disabled={busy}
                showOutsideDays={false}
            />
            <DialogFooter>
                <Button type="button" variant="outline" disabled={busy} onClick={cancel}>
                    Отмена
                </Button>
                <Button
                    type="button"
                    disabled={busy || !canSave}
                    onClick={handleSubmit(() => submit(changes))}
                >
                    ОК
                </Button>
            </DialogFooter>
        </>
    )
}
