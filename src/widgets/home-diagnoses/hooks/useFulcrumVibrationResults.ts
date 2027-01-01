import {useQueries, useQuery} from '@tanstack/react-query'
import {useEffect, useRef} from 'react'

import {queryKeys} from '@/shared/api'

import {diagnosisRepository} from '../api/diagnosis-repository'
import {fulcrumScaleRepository} from '../api/fulcrum-scale-repository'
import {
    vibrationRequests,
    vibrationRows,
    vibrationReference,
    type VibrationMeasurement,
} from '../utils/fulcrum-vibration'

function useVibrationScale(uid: number, runId: number | null) {
    return useQuery({
        queryKey: queryKeys.home.diagnosisVibrationScale(uid, runId),
        queryFn: () => fulcrumScaleRepository.get(uid, runId!),
        enabled: runId !== null,
        retry: false,
    })
}

/** Загружает результаты и пределы для панели виброскорости. */
export function useFulcrumVibrationResults(uid: number, measurements: VibrationMeasurement[]) {
    const runs = vibrationRequests(measurements)
    const reported = useRef(new Map<string, number>())
    const results = useQueries({
        queries: runs.map((run) => ({
            queryKey: queryKeys.home.diagnosisRun(uid, run.id),
            queryFn: () => diagnosisRepository.getById(uid, run),
            retry: false,
        })),
    })
    useEffect(() => {
        results.forEach((result, index) => {
            const run = runs[index]
            if (!run || !result.isError) return
            const key = `${uid}:${run.id}`
            if (reported.current.get(key) === result.errorUpdatedAt) return
            reported.current.set(key, result.errorUpdatedAt)
            console.error(
                '[Главная] Не удалось загрузить результат виброскорости',
                {uid, runId: run.id, date: run.date},
                result.error,
            )
        })
    }, [results, runs, uid])
    const rows = vibrationRows(measurements, runs, results)
    const pending = results.some((result) => result.isPending)
    const scale = useVibrationScale(uid, pending ? null : (vibrationReference(rows)?.runId ?? null))
    return {runs: rows, pending, failed: results.some((result) => result.isError), scale}
}
