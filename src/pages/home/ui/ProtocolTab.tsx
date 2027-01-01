import {useRef} from 'react'
import {createPortal} from 'react-dom'

import {DiagnosisArchiveEditor, isPartialDiagnosisHistory} from '@/entities/diagnosis'
import {ReportDocumentDialog} from '@/features/diagnosis-report'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {ScrollArea} from '@/shared/ui/scroll-area'
import type {SchemeLeave} from '@/widgets/home-diagnoses'

import {useProtocol} from '../hooks/useProtocol'
import {useProtocolLeave} from '../hooks/useProtocolLeave'
import {ProtocolSelection, ProtocolLeaveDialog} from './ProtocolSelection'

export function ProtocolTab({
    uid,
    actions,
    beforeLeave,
}: {
    uid: number
    actions: HTMLElement | null
    beforeLeave?: SchemeLeave
}) {
    const model = useProtocol(uid)
    const confirmButton = useRef<HTMLButtonElement>(null)
    const {history, runs, selected, pending, document, selection, editor} = model
    const leave = useProtocolLeave(
        beforeLeave,
        editor.form.formState.isDirty,
        editor.pending,
        editor.save,
    )
    return (
        <section className="space-y-4 px-[clamp(16px,3.34vw,64px)] pt-5 pb-6">
            {actions &&
                createPortal(
                    <div className="flex items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            className="border-primary text-primary rounded-sm bg-white font-normal"
                            disabled={model.editor.pending || (!selection.canReset && !pending)}
                            onClick={model.reset}
                        >
                            Отмена
                        </Button>
                        <Button
                            ref={confirmButton}
                            size="sm"
                            className="rounded-sm font-normal"
                            disabled={!selected || pending || model.editor.pending}
                            onClick={() => void model.open()}
                        >
                            Сформировать
                        </Button>
                    </div>,
                    actions,
                )}
            <h2 className="text-ink text-xl font-normal">Выберите дату протокола</h2>
            {history.isError && (
                <DataState
                    tone="error"
                    title="Не удалось загрузить историю"
                    action={
                        <Button variant="outline" onClick={() => void history.refetch()}>
                            Повторить
                        </Button>
                    }
                />
            )}
            {history.isPending ? (
                <DataState tone="loading" title="Загрузка истории" />
            ) : !history.data?.length ? (
                !history.isError && <DataState title="Сохранённые диагнозы не найдены" />
            ) : (
                <>
                    {isPartialDiagnosisHistory(history.data) && (
                        <DataState tone="partial" title="Показаны последние 500 записей" />
                    )}
                    <p className="text-gray-70 text-sm">
                        Ctrl — выбрать отдельные даты, Shift — диапазон. Двойной щелчок открывает
                        протокол.
                    </p>
                    <div className="border-gray-10 bg-surface max-w-full overflow-hidden rounded-md border">
                        <ScrollArea
                            orientation="horizontal"
                            contentClassName="grid h-62 min-w-0 auto-cols-max grid-flow-col grid-rows-[repeat(7,32px)] gap-x-4 p-3"
                        >
                            {runs.map((run) => (
                                <Button
                                    key={run.id}
                                    variant="ghost"
                                    className="hover:bg-accent-10 aria-pressed:bg-blue-20 aria-pressed:hover:bg-blue-20 h-8 justify-start rounded-none px-2 text-left font-normal"
                                    aria-pressed={selection.ids.has(run.id)}
                                    disabled={
                                        pending ||
                                        (editor.pending && selection.switching?.id !== run.id)
                                    }
                                    onClick={(event) => void selection.select(run, event)}
                                    onDoubleClick={(event) => {
                                        if (!event.ctrlKey && !event.metaKey && !event.shiftKey)
                                            void model.open(run.id)
                                    }}
                                >
                                    {run.label}
                                </Button>
                            ))}
                        </ScrollArea>
                        {(selected || selection.ids.size > 1) && (
                            <div className="bg-gray-5 px-4 py-3">
                                <ProtocolSelection selection={selection} disabled={pending} />
                            </div>
                        )}
                    </div>
                </>
            )}
            {editor.missingId !== null && <DiagnosisArchiveEditor editor={editor} />}
            <ProtocolLeaveDialog leave={leave} />
            <ReportDocumentDialog
                document={document}
                close={model.close}
                confirmButton={confirmButton}
            />
        </section>
    )
}
