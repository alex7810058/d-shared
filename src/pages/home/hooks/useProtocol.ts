import {labelDiagnosisRuns, useDiagnosisHistory} from '@/entities/diagnosis'
import {useReportDocument} from '@/features/diagnosis-report'

import {getAssignedReportId} from '../api/assigned-report'
import {useProtocolSelection} from './useProtocolSelection'

/** Загружает архив агрегата и управляет просмотром сформированного протокола. */
export function useProtocol(uid: number) {
    const history = useDiagnosisHistory(uid, {refetchOnMount: 'always'})
    const report = useReportDocument(uid)
    const runs = labelDiagnosisRuns(history.data ?? [])
    const selection = useProtocolSelection(
        uid,
        runs,
        report.close,
        history.isSuccess && history.fetchStatus === 'idle',
    )
    const {editor, selected} = selection

    function reset() {
        report.reset()
        selection.reset()
    }

    async function open(runId = selected?.id) {
        const {switching} = selection
        if (!runId || runId !== (switching?.id ?? selected?.id)) return
        await report.open(async (signal) => {
            if (!(await (switching?.saved ?? editor.save())) || signal.aborted) return null
            return {runId, reportId: await getAssignedReportId(uid)}
        })
    }

    return {...report, history, runs, selected, editor, selection, reset, open}
}
