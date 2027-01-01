import {labelDiagnosisRuns} from '@/entities/diagnosis'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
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

import type {useDiagnosisComparison} from '../hooks/useDiagnosisComparison'

/** Выбор ровно двух сохранённых результатов по макету Figma 735:33897. */
export function DiagnosisComparisonDialog({
    model,
}: {
    model: ReturnType<typeof useDiagnosisComparison>
}) {
    const {history, draft} = model
    return (
        <Dialog open={model.open} onOpenChange={model.setOpen}>
            <DialogContent className="gap-4 p-4 sm:max-w-166">
                <DialogHeader>
                    <DialogTitle className="-mx-4 -mt-4 min-h-14 py-3">
                        Выберите диагнозы для сравнения
                    </DialogTitle>
                    <DialogDescription>
                        Выберите ровно две даты. Выбрано: {draft.length} из 2.
                    </DialogDescription>
                </DialogHeader>
                {history.isPending ? (
                    <DataState tone="loading" title="Загрузка истории" />
                ) : history.isError ? (
                    <DataState
                        tone="error"
                        title="Не удалось загрузить историю"
                        action={
                            <Button variant="outline" onClick={() => void history.refetch()}>
                                Повторить
                            </Button>
                        }
                    />
                ) : !history.data?.length ? (
                    <DataState title="Сохранённые диагнозы не найдены" />
                ) : (
                    <>
                        {history.data.length < 2 && (
                            <DataState title="Для сравнения нужны два сохранённых диагноза" />
                        )}
                        {history.data.length === 500 && (
                            <DataState tone="partial" title="Показаны последние 500 записей" />
                        )}
                        <ScrollArea
                            orientation="horizontal"
                            className="h-73.75"
                            contentClassName="grid h-73.75 auto-cols-max grid-flow-col grid-rows-[repeat(9,32px)] gap-x-4"
                        >
                            {labelDiagnosisRuns(history.data).map((run) => {
                                const checked = draft.some((item) => item.id === run.id)
                                return (
                                    <label
                                        key={run.id}
                                        className="flex h-8 min-w-50 items-center gap-2 px-1 text-base has-disabled:opacity-50"
                                    >
                                        <Checkbox
                                            checked={checked}
                                            disabled={!checked && draft.length === 2}
                                            onCheckedChange={() => model.toggle(run)}
                                        />
                                        <span>{run.label}</span>
                                    </label>
                                )
                            })}
                        </ScrollArea>
                    </>
                )}
                <DialogFooter>
                    <Button size="sm" variant="outline" onClick={() => model.setOpen(false)}>
                        Отмена
                    </Button>
                    <Button
                        size="sm"
                        disabled={draft.length !== 2 || history.isPending || history.isError}
                        onClick={model.confirm}
                    >
                        Ок
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
