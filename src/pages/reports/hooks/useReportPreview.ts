import {useQuery, useQueryClient} from '@tanstack/react-query'

import {diagnosisRepository} from '@/entities/diagnosis'
import type {ReportDraft} from '@/features/diagnosis-report'
import {queryKeys} from '@/shared/api'

import {getReportPreview} from '../api/report-catalog'
import {strengthInput} from '../model/template'

/** Фиксирует диагноз для счётчика и PDF на время редактирования. */
export function useReportPreview(
    uid: number,
    probability: ReportDraft['minPrb'],
    strength: string,
) {
    const client = useQueryClient()
    const selected =
        client.getQueryData<number | null>(queryKeys.home.displayedDiagnosis(uid)) ?? undefined
    const run = useQuery({
        queryKey: queryKeys.reportPreviewRun(uid, selected),
        enabled: uid > 0,
        retry: false,
        staleTime: Infinity,
        gcTime: 0,
        queryFn: async () => selected ?? (await diagnosisRepository.getLatest(uid))?.runId ?? null,
    })
    const runId = run.data ?? undefined
    const parsed = strengthInput.safeParse(strength).data
    const preview = useQuery({
        queryKey: queryKeys.reportPreview(runId),
        enabled: !!runId,
        retry: false,
        staleTime: Infinity,
        gcTime: 0,
        queryFn: () => getReportPreview(runId!),
    })
    if (!uid)
        return {
            hint: 'Для предпросмотра выберите агрегат на «Главной».',
        }
    if (run.isError) return {hint: 'Не удалось получить диагноз.'}
    if (run.data === null) return {hint: 'У агрегата нет сохранённого диагноза.'}
    if (parsed === undefined) return {hint: 'Проверьте минимальную силу дефекта.'}
    if (preview.isError)
        return {
            runId,
            hint: 'Не удалось подсчитать дефекты.',
        }
    if (!preview.data || !runId) return {hint: 'Считаем дефекты…'}
    const {total, levels} = preview.data
    const {minimumProbability, strengths} = levels[probability]
    const matched = strengths.filter((value) => value >= parsed).length
    return {
        runId,
        hint: total
            ? `Дефекты в отчёте — ${matched} из ${total}`
            : 'В диагнозе нет дефектов для отбора',
        percent: Number((minimumProbability * 100).toFixed(4)).toLocaleString('ru-RU', {
            maximumFractionDigits: 4,
        }),
    }
}
