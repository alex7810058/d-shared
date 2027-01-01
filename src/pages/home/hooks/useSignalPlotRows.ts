import {useMemo} from 'react'

import type {SpectraEntry} from '@/features/measurement-selection'

import type {SpectrumSeries} from '../model/spectra'
import {useSpectrumColors} from './useSpectrumColors'
import {useSpectrumOverviewSeries} from './useSpectrumSeries'

export type SignalPlotRow = {
    entry: SpectraEntry
    color: string
    data: SpectrumSeries | null | undefined
    error: Error | null
    isPending: boolean
}

/** Возвращает исходные ряды сигналов и состояния загрузки в порядке записей. */
export function useSignalPlotRows(entries: SpectraEntry[]): SignalPlotRow[] {
    const queries = useSpectrumOverviewSeries(entries)
    const spectrumColors = useSpectrumColors()
    return useMemo(
        () =>
            entries.map((entry, index) => {
                const query = queries[index]
                return {
                    entry,
                    color: spectrumColors[index % spectrumColors.length] ?? '',
                    data: query?.data,
                    error: query?.error ?? null,
                    isPending: query?.isPending ?? true,
                }
            }),
        [entries, queries, spectrumColors],
    )
}
