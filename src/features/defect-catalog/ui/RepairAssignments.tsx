import {Plus, Trash2} from 'lucide-react'
import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Dialog, DialogContent, DialogTitle, DialogTrigger} from '@/shared/ui/dialog'
import {
    ScrollableTable,
    TableHeader,
    TableHead,
    TableBody,
    TableRow,
    TableCell,
} from '@/shared/ui/table'

import type {DefectRepairWorks} from '../hooks/useDefectRepairWorks'
import {useRepairAssignments} from '../hooks/useRepairAssignments'
import {RepairPicker} from './RepairPicker'

export function AssignmentTable({
    rows,
    selected,
    onToggle,
}: {
    rows: {code: string; name: string}[]
    selected?: ReadonlySet<string>
    onToggle?: (code: string) => void
}) {
    return (
        <ScrollableTable
            aria-label="Назначенные ремонтные работы"
            containerClassName="max-h-96 rounded-md border"
        >
            <TableHeader className="bg-blue-10 sticky top-0 z-10">
                <TableRow>
                    {onToggle && (
                        <TableHead className="w-9">
                            <span className="sr-only">Выбор</span>
                        </TableHead>
                    )}
                    <TableHead className="w-24 text-black">Код</TableHead>
                    <TableHead className="text-black">Название</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map(({code, name}, index) => (
                    <TableRow
                        key={code + '-' + index}
                        data-state={selected?.has(code) ? 'selected' : undefined}
                        className={onToggle ? 'cursor-pointer' : undefined}
                        onClick={onToggle ? () => onToggle(code) : undefined}
                    >
                        {onToggle && (
                            <TableCell>
                                <Checkbox
                                    aria-label={'Выбрать работу ' + code}
                                    checked={selected?.has(code)}
                                    onClick={(event) => event.stopPropagation()}
                                    onCheckedChange={() => onToggle(code)}
                                />
                            </TableCell>
                        )}
                        <TableCell className="py-1.5 tabular-nums">{code}</TableCell>
                        <TableCell className="py-1.5 wrap-anywhere whitespace-pre-wrap">
                            {name}
                        </TableCell>
                    </TableRow>
                ))}
                {!rows.length && (
                    <TableRow>
                        <TableCell colSpan={3}>Нет назначенных работ</TableCell>
                    </TableRow>
                )}
            </TableBody>
        </ScrollableTable>
    )
}

export function RepairAssignments({
    catalog,
    blocked,
}: {
    catalog: DefectRepairWorks
    blocked: boolean
}) {
    const [confirm, setConfirm] = useState(false)
    const [open, setOpen] = useState(false)
    const {codes, assign, selected, saving, rows, toggle, removeSelected, afterDelete} =
        useRepairAssignments(catalog.items, blocked)
    return (
        <section className="max-w-208 space-y-2 text-black">
            <div className="flex items-center gap-2">
                <Dialog
                    open={open}
                    onOpenChange={(value) => {
                        if (!saving) setOpen(value)
                    }}
                >
                    <DialogTrigger asChild>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            title="Добавить ремонтные работы"
                            aria-label="Добавить ремонтные работы"
                            disabled={blocked || saving}
                        >
                            <Plus className="size-5!" />
                        </Button>
                    </DialogTrigger>
                    {open && (
                        <RepairPicker
                            catalog={catalog}
                            codes={codes}
                            blocked={blocked}
                            saving={saving}
                            onCancel={() => setOpen(false)}
                            onAdd={(next) => {
                                assign(next)
                                setOpen(false)
                            }}
                            onDeleted={afterDelete}
                        />
                    )}
                </Dialog>
                <Dialog open={confirm} onOpenChange={setConfirm}>
                    <DialogTrigger asChild>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            title="Снять выбранные назначения"
                            aria-label="Снять выбранные назначения"
                            disabled={blocked || !selected.size}
                        >
                            <Trash2 className="size-5!" />
                        </Button>
                    </DialogTrigger>
                    <DialogContent
                        className="font-catalogs"
                        showCloseButton={false}
                        aria-describedby={undefined}
                    >
                        <DialogTitle>Снять выбранные назначения?</DialogTitle>
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setConfirm(false)}
                            >
                                Нет
                            </Button>
                            <Button
                                type="button"
                                disabled={blocked}
                                onClick={() => {
                                    removeSelected()
                                    setConfirm(false)
                                }}
                            >
                                Да
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            </div>
            <AssignmentTable rows={rows} selected={selected} onToggle={toggle} />
        </section>
    )
}
