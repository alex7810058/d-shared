import {useQuery} from '@tanstack/react-query'

import {diagnosisRepository, type DiagnosisRun} from '@/entities/diagnosis'
import {queryKeys} from '@/shared/api'

import {orderDefects} from '../utils/utils'

/** Загружает дефекты именно того диагноза, к которому относится наряд. */
export function useOrderDefects(uid: number, run: DiagnosisRun) {
    const query = useQuery({
        queryKey: queryKeys.home.diagnosisRun(uid, run.id),
        queryFn: () => diagnosisRepository.getById(uid, run),
    })
    return {query, defects: orderDefects(query.data)}
}
