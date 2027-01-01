import {ChevronDown} from 'lucide-react'
import type {ReactNode} from 'react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {DiagnosisRun} from '../model/diagnosis'
import type {labelDiagnosisRuns} from '../utils/label-diagnosis-runs'

/** Открывает архив по дате выбранного диагноза. */
export function DiagnosisDateButton({date, onClick}: {date?: string; onClick: () => void}) {
    return (
        <Button
            variant="link"
            aria-label="Просмотреть диагноз за другую дату"
            className="h-auto p-0 text-2xl font-normal"
            onClick={onClick}
        >
            {date
                ? new Intl.DateTimeFormat('ru-RU', {
                      dateStyle: 'short',
                      timeStyle: 'medium',
                  })
                      .format(new Date(date))
                      .replace(',', '')
                : 'выбрать дату'}
            <ChevronDown className="size-4" aria-hidden="true" />
        </Button>
    )
}

/** Показывает записи архива в порядке, полученном от сервера. */
export function DiagnosisDateList({
    runs,
    selectedId,
    onSelect,
    pending = false,
}: {
    runs: ReturnType<typeof labelDiagnosisRuns>
    selectedId?: number
    onSelect: (run: DiagnosisRun) => void
    pending?: boolean
}) {
    return (
        <ScrollArea
            orientation="horizontal"
            className="h-73.75"
            contentClassName="grid h-73.75 min-w-0 auto-cols-max grid-flow-col grid-rows-[repeat(8,32px)] gap-x-4"
            viewportProps={{
                onWheel: (event) => {
                    event.currentTarget.scrollLeft += event.deltaY
                },
            }}
        >
            {runs.map((run) => (
                <Button
                    key={run.id}
                    variant="ghost"
                    className="hover:bg-accent-10 aria-pressed:bg-blue-20 aria-pressed:hover:bg-blue-20 h-8 min-w-40 justify-start rounded-none px-2 text-left text-base font-normal text-[#292929]"
                    aria-pressed={selectedId === run.id}
                    disabled={pending}
                    onClick={() => onSelect(run)}
                >
                    {run.label}
                </Button>
            ))}
        </ScrollArea>
    )
}

/** Подтверждает выбор даты отдельно от просмотра записей архива. */
export function DiagnosisDateDialog({
    open,
    onOpenChange,
    onConfirm,
    disabled,
    children,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
    onConfirm: () => void
    disabled: boolean
    children: ReactNode
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[95vh] gap-4 overflow-y-auto p-4 sm:max-w-136">
                <DialogHeader>
                    <DialogTitle className="-mx-4 -mt-4 h-14 min-h-14 py-0">
                        Выберите дату диагностирования
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        Выберите сохранённый диагноз для просмотра.
                    </DialogDescription>
                </DialogHeader>
                {children}
                <DialogFooter>
                    <Button size="sm" variant="outline" onClick={() => onOpenChange(false)}>
                        Отмена
                    </Button>
                    <Button size="sm" disabled={disabled} onClick={() => onConfirm()}>
                        Ок
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
