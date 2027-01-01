import {ChevronLeft, ChevronRight} from 'lucide-react'
import {Fragment, useId, useMemo, useState} from 'react'

import {defaultHierarchy, useHierarchyNames} from '@/entities/application-settings'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'
import {Table, TableBody, TableCell, TableRow} from '@/shared/ui/table'

import type {
    Std3300ReceptionPreviewCapture,
    Std3300ReceptionPreviewEntry,
} from '../api/std3300-reception-preview'
import {useStd3300ReceptionPreview} from '../hooks/useStd3300ReceptionPreview'
import {
    getStd3300PreviewDetails,
    getStd3300PreviewName,
    getStd3300PreviewUnit,
} from '../utils/std3300-reception-preview'

const rowsPerPage = 100

function PreviewRecords({records}: {records: Std3300ReceptionPreviewEntry[]}) {
    const {unit} = useHierarchyNames()
    const modes = [
        {value: 'all', label: 'Все'},
        {
            value: 'unit',
            // Winads/AcousDlg.cpp подставляет имя в шаблон «По %sам» без склонения.
            label: unit.trim() && unit !== defaultHierarchy.unit ? `По ${unit}ам` : 'По агрегатам',
        },
    ] as const
    const unitLabel = useId()
    const headingId = useId()
    const [mode, setMode] = useState<(typeof modes)[number]['value']>('all')
    const [unitIndex, setUnitIndex] = useState('0')
    const [page, setPage] = useState(0)
    const [selectedNumber, setSelectedNumber] = useState<number>()
    const {entries, units} = useMemo(() => {
        const unitCounts = new Map<string, number>()
        const entries = records.map(({record, number}) => {
            const unit = getStd3300PreviewUnit(record)
            unitCounts.set(unit, (unitCounts.get(unit) ?? 0) + 1)
            return {record, unit, number}
        })
        const units = [...unitCounts].sort(([left], [right]) => left.localeCompare(right, 'ru'))
        return {entries, units}
    }, [records])
    const selectedUnit = units[Number(unitIndex)]?.[0]
    const filtered = mode === 'unit' ? entries.filter(({unit}) => unit === selectedUnit) : entries
    const rows = filtered.slice(page * rowsPerPage, (page + 1) * rowsPerPage)
    const selected = rows.find(({number}) => number === selectedNumber) ?? rows[0]

    return (
        <div className="grid min-h-0 gap-4 sm:grid-cols-[minmax(12rem,2fr)_minmax(0,3fr)]">
            <section className="flex min-h-0 min-w-0 flex-col gap-3">
                <SegmentedControl
                    aria-label="Показать записи"
                    options={modes}
                    value={mode}
                    onValueChange={(next) => {
                        setMode(next)
                        setPage(0)
                    }}
                />
                <div className="space-y-1">
                    <label className="block text-sm" htmlFor={unitLabel}>
                        {unit === defaultHierarchy.unit ? 'Агрегаты' : unit}
                    </label>
                    <Select
                        value={unitIndex}
                        onValueChange={(next) => {
                            setUnitIndex(next)
                            setPage(0)
                        }}
                    >
                        <SelectTrigger
                            id={unitLabel}
                            aria-label={unit.trim() ? undefined : 'Агрегаты'}
                            className="w-full"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {units.map(([unit, count], index) => (
                                <SelectItem key={unit} value={String(index)}>
                                    {unit || 'Без имени'} · {count}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="flex min-h-28 min-w-0 flex-1 flex-col rounded-md border">
                    <div className="bg-gray-5 flex flex-wrap items-center justify-between gap-x-2 rounded-t-md border-b px-3 py-1.5 text-sm">
                        <h3 id={headingId} className="font-medium">
                            Записи
                        </h3>
                        <span className="text-muted-foreground text-xs">
                            Всего записей: {entries.length}
                        </span>
                    </div>
                    <ScrollArea
                        key={`${mode}:${unitIndex}:${page}`}
                        className="min-h-0 flex-1 max-sm:max-h-40"
                        viewportClassName="[&>div]:block!"
                    >
                        <Table aria-labelledby={headingId}>
                            <TableBody>
                                {rows.map(({record, number}) => {
                                    const name = getStd3300PreviewName(record)
                                    return (
                                        <TableRow
                                            key={number}
                                            data-state={number === selected?.number && 'selected'}
                                        >
                                            <TableCell className="p-0">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-auto min-h-8 w-full justify-start rounded-none px-3 py-1 font-normal hover:bg-transparent focus-visible:ring-inset"
                                                    aria-pressed={number === selected?.number}
                                                    onClick={() => setSelectedNumber(number)}
                                                    title={name}
                                                >
                                                    <span className="min-w-0 truncate">{name}</span>
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                    </ScrollArea>
                </div>
                {filtered.length > rowsPerPage && (
                    <div className="flex justify-end gap-1">
                        <Button
                            size="icon-sm"
                            variant="outline"
                            aria-label="Предыдущие записи"
                            title="Предыдущие записи"
                            disabled={page === 0}
                            onClick={() => setPage(page - 1)}
                        >
                            <ChevronLeft />
                        </Button>
                        <Button
                            size="icon-sm"
                            variant="outline"
                            aria-label="Следующие записи"
                            title="Следующие записи"
                            disabled={(page + 1) * rowsPerPage >= filtered.length}
                            onClick={() => setPage(page + 1)}
                        >
                            <ChevronRight />
                        </Button>
                    </div>
                )}
            </section>
            {selected && (
                <section
                    aria-label="Запись"
                    className="min-h-0 min-w-0 overflow-y-auto rounded-md border p-3"
                >
                    <h3 className="mb-2 text-sm font-medium">Запись</h3>
                    <dl className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 text-sm">
                        {getStd3300PreviewDetails(selected.record, selected.number, unit).map(
                            ([label, value, key]) => (
                                <Fragment key={key ?? label}>
                                    <dt className="text-muted-foreground">{label}</dt>
                                    <dd className="wrap-anywhere">
                                        {value === '' ? '—' : (value ?? '—')}
                                    </dd>
                                </Fragment>
                            ),
                        )}
                    </dl>
                </section>
            )}
        </div>
    )
}

export function Std3300ReceptionPreview({
    capture,
    disabled,
}: {
    capture: Std3300ReceptionPreviewCapture | undefined
    disabled: boolean
}) {
    const {open, records, setVisible} = useStd3300ReceptionPreview(capture)
    return (
        <Dialog open={open} onOpenChange={setVisible}>
            <DialogTrigger asChild>
                <Button size="sm" variant="outline" disabled={disabled || !capture}>
                    Просмотр
                </Button>
            </DialogTrigger>
            <DialogContent
                className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-y-auto sm:min-h-[min(34rem,calc(100dvh-2rem))] sm:max-w-3xl"
                aria-describedby={undefined}
                showCloseButton={false}
            >
                <DialogHeader>
                    <DialogTitle>Просмотр упакованных записей</DialogTitle>
                </DialogHeader>
                {records ? (
                    <PreviewRecords records={records} />
                ) : (
                    <DataState tone="loading" title="Загружаем принятые записи…" />
                )}
                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="outline">Закрыть</Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
