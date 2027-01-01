import {useEffect} from 'react'

import type {SpectraEntry} from '@/features/measurement-selection'

import {convertSpectrumUnits, type SpectrumUnits} from '../utils/spectrum-units'
import type {useSpectrumOverviewSeries} from './useSpectrumSeries'

/** Сообщает панели, доступен ли пересчёт всех загруженных спектров набора. */
export function useSpectrumUnitsAvailability(
    entries: SpectraEntry[],
    queries: ReturnType<typeof useSpectrumOverviewSeries>,
    onChange: (available: boolean) => void,
) {
    const availableSeries = entries.flatMap((entry, index) => {
        const data = queries[index]?.data
        return data ? [{entry, data}] : []
    })
    const available =
        availableSeries.length > 0 &&
        availableSeries.every(
            ({entry, data}) =>
                convertSpectrumUnits(data, entry, entry.units as SpectrumUnits) !== undefined,
        )
    useEffect(() => onChange(available), [available, onChange])
    return available
}
