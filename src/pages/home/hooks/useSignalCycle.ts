import {skipToken, useQuery} from '@tanstack/react-query'
import {useMemo} from 'react'

import type {AcousticRecord, SpectraEntry} from '@/features/measurement-selection'
import {queryKeys} from '@/shared/api'

import {getSignalCycleMs, isTachometer, selectTachometer} from '../utils/spectrum-statistics'
import type {SignalPlotRow} from './useSignalPlotRows'
import {useTachometerSeries} from './useSpectrumSeries'

/** Сначала ищет фазоотметчик в просмотре, затем среди записей того же измерения до фильтрации. */
export function useSignalCycle(active: SpectraEntry, rows: SignalPlotRow[]) {
    const {period, uid} = active
    const id = period.source === 'savedMeasurements' ? period.unitId : uid
    const {data: records} = useQuery<AcousticRecord[]>({
        queryKey: queryKeys.home.acousticRecords(
            id,
            period.ts,
            period.objectIdKnown,
            period.objectId,
        ),
        queryFn: skipToken,
    })
    const selected = selectTachometer(rows.map(({entry}) => entry))
    const fallback = selected ? undefined : records?.findLast(isTachometer)
    const extra = useTachometerSeries(fallback && {...fallback, uid, period})
    const series = selected ? rows.find(({entry}) => entry.key === selected.key)?.data : extra
    return useMemo(() => getSignalCycleMs(series ?? undefined), [series])
}
