import {queryOptions, useQueries, useQuery, type UseQueryResult} from '@tanstack/react-query'
import {toast} from 'sonner'

import type {AcousticRecord, SpectraEntry} from '@/features/measurement-selection'
import {queryKeys} from '@/shared/api'

import {readSpectrumSeries, SpectrumAxisUnavailable} from '../api/spectrum-series-repository'
import type {SpectrumSeries} from '../model/spectra'

type SeriesRecord = AcousticRecord & Pick<SpectraEntry, 'period' | 'uid'>

function spectrumSeriesOptions(entry: SeriesRecord, notifyError: boolean) {
    const unitId = entry.period.source === 'savedMeasurements' ? entry.period.unitId : undefined
    return queryOptions({
        queryKey: queryKeys.home.acousticSeries(unitId ?? entry.uid, entry.source, entry.recordId),
        queryFn: async ({signal}) => {
            try {
                return await readSpectrumSeries({...entry, unitId}, signal)
            } catch (error) {
                if (notifyError && !signal.aborted && !(error instanceof SpectrumAxisUnavailable)) {
                    toast.error(
                        entry.acsType === 2
                            ? 'Не удалось загрузить сигнал'
                            : 'Не удалось загрузить спектр',
                    )
                }
                throw error
            }
        },
        retry: false,
    })
}

function combineSpectrumQueries(results: UseQueryResult<SpectrumSeries | null>[]) {
    return results.map(({data, error, isPending}) => ({data, error, isPending}))
}

/** Загружает отсчёты активной записи. При наличии обзора чтением набора управляет обзор. */
export function useSpectrumSeries(entry: SpectraEntry, hasOverview: boolean) {
    return useQuery({
        ...spectrumSeriesOptions(entry, true),
        enabled: !hasOverview,
    })
}

/** Загружает фоновый тахосигнал, не добавляя кривую в набор просмотра. */
export function useTachometerSeries(entry: SeriesRecord | undefined) {
    const queries = entry ? [spectrumSeriesOptions(entry, false)] : []
    const [result] = useQueries({queries})
    return result?.data
}

/** Загружает спектры набора через тот же кэш, который использует верхний график. */
export function useSpectrumOverviewSeries(entries: SpectraEntry[]) {
    return useQueries({
        queries: entries.map((entry) =>
            spectrumSeriesOptions(entry, entries.length === 1 && entry.acsType === 2),
        ),
        combine: combineSpectrumQueries,
    })
}
