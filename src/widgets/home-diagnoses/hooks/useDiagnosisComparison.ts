import {useState} from 'react'

import {useDiagnosisHistory} from '@/entities/diagnosis'

import type {DiagnosisRun} from '../model/diagnosis'

/** Управляет черновиком выбора и подтверждённой парой сохранённых диагнозов агрегата. */
export function useDiagnosisComparison(uid: number, revision = 0) {
    const [open, setOpen] = useState(false)
    const [draft, setDraft] = useState<DiagnosisRun[]>([])
    const [selection, setSelection] = useState<{revision: number; pair: DiagnosisRun[]} | null>(
        null,
    )
    const history = useDiagnosisHistory(uid, {enabled: open, retry: false})
    const pair =
        selection?.revision === revision &&
        selection.pair.every((run) => history.data?.some((row) => row.id === run.id))
            ? selection.pair
            : []
    const validDraft = draft.filter((run) => history.data?.some((item) => item.id === run.id))
    return {
        open,
        draft: validDraft,
        pair,
        history,
        setOpen: (value: boolean) => {
            if (value) setDraft(pair)
            setOpen(value)
        },
        toggle: (run: DiagnosisRun) =>
            setDraft((current) => {
                const valid = current.filter((item) =>
                    history.data?.some((row) => row.id === item.id),
                )
                return valid.some((item) => item.id === run.id)
                    ? valid.filter((item) => item.id !== run.id)
                    : valid.length < 2
                      ? [...valid, run]
                      : valid
            }),
        confirm: () => {
            if (validDraft.length !== 2 || history.isError || history.isPending) return
            setSelection({
                revision,
                pair: [...validDraft].sort(
                    (a, b) => Date.parse(b.date) - Date.parse(a.date) || b.id - a.id,
                ),
            })
            setOpen(false)
        },
        finish: () => setSelection(null),
    }
}
