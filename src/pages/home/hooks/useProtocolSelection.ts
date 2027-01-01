import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {useArchiveEditor, type DiagnosisRun} from '@/entities/diagnosis'

type Modifiers = {ctrlKey: boolean; shiftKey: boolean; metaKey: boolean}

/** Изменять архив можно только для диагноза с известным маршрутом. */
export function canEditProtocolRun(run: DiagnosisRun) {
    return (
        !run.isForecast &&
        Number.isSafeInteger(run.diagnosticRouteId) &&
        Number(run.diagnosticRouteId) > 0
    )
}

/** Отделяет одиночный выбор для редактора и PDF от группы для удаления. */
export function useProtocolSelection(
    uid: number,
    runs: DiagnosisRun[],
    onDelete: () => void,
    historyReady: boolean,
) {
    const editor = useArchiveEditor(uid, runs, onDelete)
    const [group, setGroup] = useState<number[]>([])
    const [confirmation, setConfirmation] = useState<DiagnosisRun[]>([])
    const [switching, setSwitching] = useState<{id: number; saved: Promise<boolean>} | null>(null)
    const initialized = useRef(false)
    const [manual, setManual] = useState(false)
    const anchor = useRef<number | null>(null)
    const {selected} = editor
    const ids = new Set(selected ? [selected.id] : group)
    const marked = runs.filter((run) => ids.has(run.id))

    useEffect(() => {
        if (initialized.current || manual || !historyReady) return
        initialized.current = true
        // История приходит в порядке убывания времени и ID.
        editor.reset(runs.find((run) => !run.isForecast))
    }, [editor, historyReady, manual, runs])

    function assign(rows: DiagnosisRun[]) {
        editor.reset(rows.length === 1 ? rows[0] : undefined)
        setGroup(rows.length > 1 ? rows.map((run) => run.id) : [])
    }

    function reset() {
        setManual(true)
        anchor.current = null
        assign([])
    }

    async function select(run: DiagnosisRun, {ctrlKey, metaKey, shiftKey}: Modifiers) {
        if (editor.pending || switching) return
        setManual(true)
        const next = new Set(ids)
        const toggle = ctrlKey || metaKey
        if (!toggle && !shiftKey && selected?.id === run.id) {
            anchor.current = run.id
            return
        }
        const start = runs.findIndex((item) => item.id === (anchor.current ?? selected?.id))
        if (shiftKey && start >= 0) {
            const end = runs.findIndex((item) => item.id === run.id)
            if (!toggle) next.clear()
            for (const item of runs.slice(Math.min(start, end), Math.max(start, end) + 1))
                next.add(item.id)
        } else if (toggle && ids.has(run.id)) {
            next.delete(run.id)
        } else {
            if (!toggle) next.clear()
            next.add(run.id)
        }
        if (editor.form.getFieldState('comment').isDirty) {
            // Второй щелчок по новой дате может прийти до ответа на сохранение.
            const saved = editor.save()
            if (selected && !toggle && !shiftKey) setSwitching({id: run.id, saved})
            const ok = await saved
            setSwitching(null)
            if (!ok) return
        }
        anchor.current = shiftKey && start >= 0 ? runs[start]!.id : run.id
        assign(runs.filter((item) => next.has(item.id)))
    }

    const canDelete =
        marked.length === group.length && marked.length > 1 && marked.every(canEditProtocolRun)
    function confirm() {
        if (canDelete) setConfirmation(marked)
    }

    async function removeGroup() {
        if (editor.pending || !confirmation.length) return
        const routes = new Map(marked.map((run) => [run.id, run.diagnosticRouteId]))
        if (
            !canDelete ||
            marked.length !== confirmation.length ||
            !confirmation.every((run) => routes.get(run.id) === run.diagnosticRouteId)
        ) {
            setConfirmation([])
            toast.warning('Состав архива изменился. Проверьте выбранные диагнозы.')
            return
        }
        const count = await editor.removeMany(confirmation)
        setConfirmation([])
        if (count === null) return
        const failed = confirmation[count]
        if (!failed) reset()
        else {
            assign(confirmation.slice(count))
            toast.warning(
                `Удалено диагнозов — ${count} из ${confirmation.length}. Удаление № ${failed.id} не подтверждено. Остальные записи не удалялись.`,
            )
        }
    }
    return {
        editor,
        selected,
        canReset:
            ids.size > 0 ||
            editor.missingId !== null ||
            (!manual && !historyReady && runs.length > 0),
        ids,
        marked,
        switching,
        select,
        reset,
        canDelete,
        confirm,
        confirmation,
        cancel: () => setConfirmation([]),
        removeGroup,
    }
}
