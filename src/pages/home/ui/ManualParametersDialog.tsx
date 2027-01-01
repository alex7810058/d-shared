import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import {useManualParameters} from '../hooks/useManualParameters'
import type {ManualInput, ManualValue} from '../model/diagnosis-manual-input'

export function ManualParametersDialog({
    fields,
    onConfirm,
    onCancel,
}: {
    fields: ManualInput[]
    onConfirm: (values: ManualValue[]) => void
    onCancel: () => void
}) {
    const {submit, register, errors} = useManualParameters(fields, onConfirm)
    return (
        <Dialog open onOpenChange={(open) => !open && onCancel()}>
            <DialogContent className="gap-4 p-4 sm:max-w-136">
                <DialogHeader>
                    <DialogTitle className="-mx-4 -mt-4 h-14 min-h-14 py-0">
                        Значения технологических параметров
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        Введите известные значения для расчёта диагноза.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="grid gap-4">
                    <Table containerClassName="max-h-[55vh]">
                        <TableHeader className="sticky top-0 bg-white">
                            <TableRow>
                                <TableHead>Точка</TableHead>
                                <TableHead>Параметр</TableHead>
                                <TableHead className="w-32">Значение</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {fields.map((field, i) => (
                                <TableRow key={field.key} className="hover:bg-accent-10">
                                    <TableCell>{field.pointNo ?? '—'}</TableCell>
                                    <TableCell className="whitespace-normal">
                                        {field.name}
                                    </TableCell>
                                    <TableCell>
                                        <Input
                                            {...register(`values.${i}`)}
                                            inputMode="decimal"
                                            className="text-right"
                                            aria-label={`${field.name}, точка ${field.pointNo ?? '—'}`}
                                            aria-invalid={Boolean(errors?.[i])}
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <DialogFooter>
                        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
                            Отмена
                        </Button>
                        <Button size="sm" type="submit">
                            Ок
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
