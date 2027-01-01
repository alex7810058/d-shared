import {Trash2} from 'lucide-react'

import {DiagnosisArchiveEditor, labelDiagnosisRuns} from '@/entities/diagnosis'
import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {useProtocolLeave} from '../hooks/useProtocolLeave'
import {canEditProtocolRun, type useProtocolSelection} from '../hooks/useProtocolSelection'

export function ProtocolSelection({
    selection,
    disabled,
}: {
    selection: ReturnType<typeof useProtocolSelection>
    disabled: boolean
}) {
    const {selected, editor, marked, confirmation, canDelete} = selection
    if (selected) {
        if (!selected.isForecast && !canEditProtocolRun(selected))
            return (
                <div className="space-y-2 text-sm">
                    <p>
                        Запись без маршрута. Доступны просмотр комментария и формирование протокола.
                    </p>
                    <p className="wrap-anywhere whitespace-pre-wrap">
                        {selected.comment?.trim() || 'Комментария нет'}
                    </p>
                </div>
            )
        return <DiagnosisArchiveEditor editor={editor} disabled={disabled} />
    }
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p>
                Выбрано записей — {marked.length}.{' '}
                {canDelete
                    ? 'Для формирования протокола выберите один диагноз.'
                    : 'Для удаления выберите только диагнозы с маршрутом.'}
            </p>
            <Button
                size="sm"
                variant="outline"
                aria-label="Удалить выбранные диагнозы"
                title="Удалить выбранные диагнозы из базы данных"
                disabled={!canDelete || disabled || editor.pending}
                onClick={selection.confirm}
            >
                <Trash2 />
                Удалить из базы данных
            </Button>
            <Dialog
                open={confirmation.length > 0}
                onOpenChange={(open) => {
                    if (!open && !editor.pending) selection.cancel()
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Удалить выбранные диагнозы из базы данных?</DialogTitle>
                        <DialogDescription>
                            Будут удалены диагнозы и их результаты. Измерения сохранятся. Если
                            произойдёт ошибка, уже удалённые записи не восстановятся.
                        </DialogDescription>
                    </DialogHeader>
                    <ul className="max-h-[40vh] overflow-y-auto text-sm">
                        {labelDiagnosisRuns(confirmation).map((run) => (
                            <li key={run.id}>
                                {run.dateLabel} · № {run.id}
                            </li>
                        ))}
                    </ul>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={editor.pending}
                            onClick={selection.cancel}
                        >
                            Отмена
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={editor.pending}
                            onClick={() => void selection.removeGroup()}
                        >
                            Удалить
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}

export function ProtocolLeaveDialog({leave}: {leave: ReturnType<typeof useProtocolLeave>}) {
    return (
        <Dialog
            open={leave.open}
            onOpenChange={(open) => {
                if (!open && !leave.busy) leave.stay()
            }}
        >
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        {leave.busy
                            ? 'Изменение архива'
                            : leave.dirty
                              ? 'Сохранить комментарий к диагнозу?'
                              : 'Перейти к выбранному разделу?'}
                    </DialogTitle>
                    <DialogDescription>
                        {leave.busy
                            ? 'Дождитесь завершения операции.'
                            : leave.dirty
                              ? 'При переходе без сохранения введённый текст будет потерян.'
                              : 'Операция завершена.'}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="sm:flex-wrap">
                    <Button variant="outline" disabled={leave.busy} onClick={leave.stay}>
                        Остаться
                    </Button>
                    <Button variant="outline" disabled={leave.busy} onClick={leave.discard}>
                        {leave.dirty ? 'Перейти без сохранения' : 'Перейти'}
                    </Button>
                    {leave.dirty && (
                        <Button disabled={leave.busy} onClick={() => void leave.saveAndLeave()}>
                            Сохранить и перейти
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
