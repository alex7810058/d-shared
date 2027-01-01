import {skipToken, useQuery} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

import {labelDiagnosisRuns, useDiagnosisHistory} from '@/entities/diagnosis'
import {queryKeys} from '@/shared/api'

import {getArchivedDiagnosis} from '../api/archived-diagnosis'
/** Загружает историю и подробности выбранного архивного диагноза. */
export function useForecastArchive(uid: number, diagnosticRouteId?: number) {
    const [selectedId, setSelectedId] = useState<number | null>(null)
    const history = useDiagnosisHistory(uid, {retry: false})
    // История старого формата и записи без доступного маршрута остаются для чтения.
    const runs = labelDiagnosisRuns(
        (history.data ?? []).filter(
            (row) =>
                !row.isForecast &&
                (!diagnosticRouteId ||
                    !row.diagnosticRouteId ||
                    row.diagnosticRouteId === diagnosticRouteId),
        ),
    )
    const selected = runs.find((run) => run.id === selectedId)
    const diagnosis = useQuery({
        queryKey: queryKeys.home.archivedDiagnosis(uid, selected?.id ?? null),
        queryFn: selected ? () => getArchivedDiagnosis(uid, selected.id) : skipToken,
        retry: false,
    })
    useEffect(() => {
        if (history.error) toast.error('Не удалось загрузить историю диагнозов')
    }, [history.error])
    useEffect(() => {
        if (diagnosis.error) toast.error('Не удалось открыть архивный диагноз')
    }, [diagnosis.error])

    return {history, runs, selected, setSelectedId, diagnosis}
}
