import {useQuery} from '@tanstack/react-query'

import {schemeElements} from '@/entities/aggregate'
import {diagnosisRepository, schemeReadings} from '@/entities/diagnosis'
import {queryKeys} from '@/shared/api'

import type {AggregateDraft} from '../api/aggregate-draft-api'

/** Читает виброскорость последнего сохранённого диагноза рабочего агрегата. */
export function useLatestFulcrumVibrations(unit: AggregateDraft | undefined, hasImage: boolean) {
    const aggregateId = unit?.id ?? 0
    const enabled = hasImage && aggregateId > 0
    const latest = useQuery({
        queryKey: queryKeys.home.latestDiagnosis(aggregateId),
        queryFn: () => diagnosisRepository.getLatest(aggregateId),
        enabled,
        retry: false,
    })
    const run = latest.data?.runId ? {id: latest.data.runId, date: latest.data.date} : null
    const details = useQuery({
        queryKey: queryKeys.home.diagnosisRun(aggregateId, run?.id ?? null),
        queryFn: () => diagnosisRepository.getById(aggregateId, run!),
        enabled: enabled && run !== null,
        retry: false,
    })
    const diagnosis = details.data ?? latest.data
    if (!enabled || !unit || !diagnosis) return
    const current = schemeElements(unit, 'fulcrum').map(({id, number}) => ({
        id,
        number: Number(number ?? id.replace(/^f/, '')),
    }))
    return schemeReadings(current, diagnosis.fulcrums, diagnosis).vibrations
}
