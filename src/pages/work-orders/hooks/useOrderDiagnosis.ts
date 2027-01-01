import {useState} from 'react'

import {useDiagnosisHistory, type DiagnosisRun} from '@/entities/diagnosis'

import type {RepairTarget} from '../api/repair-list'
import {findOrderRun, orderHistory} from '../utils/utils'

/** До закрытия редактора сохраняет исходный диагноз даже при обновлении состава архива. */
export function useOrderDiagnosis(uid: number, target?: RepairTarget) {
    const history = useDiagnosisHistory(uid, {staleTime: 0})
    const [choice, choose] = useState<number>()
    const [draft, setDraft] = useState<number>()
    const [editing, setEditing] = useState<DiagnosisRun>()
    const loading = history.isPending || (history.isFetching && !history.isFetchedAfterMount)
    const {runs, archive} = orderHistory(history.data ?? [])
    const run =
        editing ??
        (loading || history.isError ? undefined : findOrderRun(runs, archive, choice, target))
    return {
        history,
        loading,
        missingChoice: !run && (target !== undefined || choice !== undefined),
        runs,
        run,
        draft,
        setDraft,
        confirm: () => {
            choose(draft)
            setDraft(undefined)
        },
        onEditingChange: (open: boolean) => setEditing(open ? run : undefined),
    }
}
