import {useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'

import {diagnosisRepository} from '@/entities/diagnosis'
import {useReportDocument} from '@/features/diagnosis-report'
import {queryKeys} from '@/shared/api'

import type {ReportProfile} from '../api/report-catalog'

/** Открывает выбранную форму по текущему диагнозу без смены назначения агрегата. */
export function useReportSelection(uid: number, items: ReportProfile[], defaultId: number) {
    const client = useQueryClient()
    const report = useReportDocument(uid)
    const [selectedId, select] = useState<number>()
    const selected = items.find((item) => item.id === (selectedId ?? defaultId))

    async function open(item = selected) {
        if (!uid || !item) return
        await report.open(async () => {
            const displayed = client.getQueryData<number | null>(
                queryKeys.home.displayedDiagnosis(uid),
            )
            const runId = displayed ?? (await diagnosisRepository.getLatest(uid))?.runId
            if (!runId) throw new Error('У агрегата нет сохранённого диагноза для протокола')
            return {runId, reportId: item.id}
        })
    }

    return {
        selected,
        select,
        open,
        cancel: report.reset,
        document: report.document,
        close: report.close,
        pending: report.pending,
    }
}
