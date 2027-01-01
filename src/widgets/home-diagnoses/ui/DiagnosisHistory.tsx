import {
    DiagnosisArchiveEditor,
    DiagnosisDateList,
    DiagnosisDateDialog,
    isPartialDiagnosisHistory,
    labelDiagnosisRuns,
} from '@/entities/diagnosis'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'

import type {useDiagnosis} from '../hooks/useDiagnosis'

export function DiagnosisHistory({model}: {model: ReturnType<typeof useDiagnosis>}) {
    const {history, editor} = model
    const runs = model.open ? labelDiagnosisRuns(history.data ?? []) : []
    return (
        <DiagnosisDateDialog
            open={model.open}
            onOpenChange={model.setOpen}
            disabled={!editor.selected || editor.pending}
            onConfirm={() => void model.confirm()}
        >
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
                    {isPartialDiagnosisHistory(history.data) && (
                        <DataState tone="partial" title="Показаны последние 500 записей" />
                    )}
                    <DiagnosisDateList
                        runs={runs}
                        selectedId={editor.selected?.id}
                        pending={editor.pending}
                        onSelect={(run) => void editor.select(run)}
                    />
                </>
            )}
            {(editor.missingId !== null || history.isSuccess) && (
                <DiagnosisArchiveEditor editor={editor} />
            )}
        </DiagnosisDateDialog>
    )
}
