import {Ellipsis} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import {vibrationLimits, vibrationStates} from '../../model/vibration-speed'
import {textValue} from '../../utils/utils'

const label = 'Макс. виброскорость, мм/с'
const choose = 'Выбрать предельную виброскорость'

function speedText(value: unknown) {
    return textValue(value).replace('.', ',')
}

function SpeedTable({onChange}: {onChange: (value: string) => void}) {
    return (
        <Table
            aria-label="Предельная виброскорость, мм/с"
            className="min-w-180 table-fixed"
            containerClassName="rounded-md border"
        >
            <TableHeader className="bg-blue-10">
                <TableRow>
                    <TableHead scope="col" className="w-44 py-3 align-top">
                        Состояние
                    </TableHead>
                    {vibrationLimits.map(({machine, details}) => (
                        <TableHead
                            key={machine}
                            scope="col"
                            className="py-3 text-center align-top whitespace-normal"
                        >
                            {machine}
                            <span className="mt-1 block text-xs font-normal">{details}</span>
                        </TableHead>
                    ))}
                </TableRow>
            </TableHeader>
            <TableBody>
                {vibrationStates.map((state, index) => (
                    <TableRow key={state}>
                        <TableHead scope="row">{state}</TableHead>
                        {vibrationLimits.map(({machine, speeds}) => {
                            const speed = speeds[index]!
                            const text = speedText(speed)
                            return (
                                <TableCell key={machine} className="p-1">
                                    <DialogClose asChild>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="hover:bg-blue-20 w-full tabular-nums"
                                            aria-label={`${machine}, ${state} состояние, ${text} мм/с`}
                                            onClick={() => onChange(String(speed))}
                                        >
                                            {text}
                                        </Button>
                                    </DialogClose>
                                </TableCell>
                            )
                        })}
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    )
}

/** Ручной ввод предела и выбор из таблицы для блока с виброскоростью в мм/с. */
export function VibrationSpeedField({
    value,
    onChange,
}: {
    value: unknown
    onChange: (value: string) => void
}) {
    return (
        <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
            <p className="text-sm font-semibold">{label}</p>
            <div className="flex items-center gap-2">
                <Input
                    aria-label={label}
                    inputMode="decimal"
                    value={speedText(value)}
                    onChange={(event) => {
                        const next = event.target.value.replace(',', '.')
                        if (/^\d*(?:\.\d*)?$/.test(next)) onChange(next)
                    }}
                />
                <Dialog>
                    <DialogTrigger asChild>
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label={choose}
                            title={choose}
                        >
                            <Ellipsis />
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[90vh] grid-cols-1 overflow-y-auto sm:max-w-[min(60rem,calc(100%-2rem))]">
                        <DialogTitle>Предельная виброскорость, мм/с</DialogTitle>
                        <DialogDescription>
                            Выберите значение на пересечении столбца машины и строки состояния.
                        </DialogDescription>
                        <SpeedTable onChange={onChange} />
                    </DialogContent>
                </Dialog>
            </div>
        </div>
    )
}
