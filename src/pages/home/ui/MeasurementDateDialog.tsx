import {useState} from 'react'

import {formatMeasurementDate} from '@/features/measurement-selection'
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
import {ScrollArea} from '@/shared/ui/scroll-area'

import {useMeasurementDates} from '../hooks/useMeasurementDates'

export function MeasurementDateDialog({
    uid,
    diagnosticRouteId,
    open,
    onOpenChange,
    onConfirm,
}: {
    uid: number
    diagnosticRouteId: number
    open: boolean
    onOpenChange: (open: boolean) => void
    onConfirm: (date: string) => void
}) {
    const [selected, setSelected] = useState<string | null>(null)
    const {dates, items, loadMore} = useMeasurementDates(uid, diagnosticRouteId, open)
    function setOpen(value: boolean) {
        if (!value) setSelected(null)
        onOpenChange(value)
    }
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="gap-4 p-4 sm:max-w-136">
                <DialogHeader>
                    <DialogTitle className="-mx-4 -mt-4 h-14 min-h-14 py-0">
                        Выберите дату измерения
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        Выберите время измерения для нового диагноза.
                    </DialogDescription>
                </DialogHeader>
                {dates.isPending ? (
                    <DataState tone="loading" title="Загрузка измерений" />
                ) : dates.isError && !dates.data ? (
                    <DataState
                        tone="error"
                        title="Не удалось загрузить даты измерений"
                        action={
                            <Button variant="outline" onClick={() => void dates.refetch()}>
                                Повторить
                            </Button>
                        }
                    />
                ) : !items.length ? (
                    <DataState title="Измерения подходящих типов не найдены" />
                ) : (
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
                        {items.map((date) => (
                            <Button
                                key={date}
                                variant="ghost"
                                className="h-8 min-w-40 justify-start rounded-none px-2 text-left text-base font-normal text-[#292929] aria-pressed:bg-[#f5f5f5]"
                                aria-pressed={selected === date}
                                onClick={() => setSelected(date)}
                            >
                                {formatMeasurementDate(date)}
                            </Button>
                        ))}
                    </ScrollArea>
                )}
                <DialogFooter>
                    {dates.hasNextPage && (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={dates.isFetching}
                            onClick={() => void loadMore()}
                        >
                            {dates.isFetchNextPageError ? 'Повторить загрузку' : 'Загрузить ещё'}
                        </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setOpen(false)}>
                        Отмена
                    </Button>
                    <Button
                        size="sm"
                        disabled={!selected}
                        onClick={() => {
                            if (selected) {
                                onConfirm(selected)
                                setOpen(false)
                            }
                        }}
                    >
                        Ок
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
