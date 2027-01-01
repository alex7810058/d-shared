import {useMemo} from 'react'

import type {
    SpectrumFrequencyRange,
    SpectrumSeries,
    SpectrumStatisticsInput,
} from '../../model/spectra'
import {
    getRecordAverage,
    getSeriesAverage,
    getSpectrumSize,
    getZoneRms,
} from '../../utils/spectrum-statistics'

const valueFormat = new Intl.NumberFormat('ru-RU', {
    maximumSignificantDigits: 5,
    useGrouping: false,
})
const cycleFormat = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})

function formatValue(value: number) {
    return Number.isFinite(value) ? valueFormat.format(value) : '—'
}

/** Выводит показатели активной записи рядом с координатами маркеров. */
export function SpectrumStatistics({
    series,
    source = series,
    upperFrequency,
    units,
    left,
    right,
    detail,
    cycleMs,
}: SpectrumStatisticsInput & {
    series: SpectrumSeries
    left: number
    right?: number
    detail?: SpectrumFrequencyRange
}) {
    const {amplitudes, origin, step} = series
    const signal = series.axisUnit !== 'Hz'
    const mean = useMemo(
        () => (signal ? getSeriesAverage(amplitudes) : getRecordAverage(source, upperFrequency)),
        [amplitudes, signal, source, upperFrequency],
    )
    const last = getSpectrumSize(source, upperFrequency) - 1
    function index(x: number) {
        const sample = Math.round((x - origin) / step)
        // В CSeries::search_less дополнительный отсчёт имеет индекс последней линии.
        return sample === amplitudes.length - 1 ? last : sample
    }
    const start = index(left)
    const end = right === undefined ? last : index(right)
    const rms = useMemo(
        () => getZoneRms(amplitudes, start, end, units, signal ? mean : undefined),
        [amplitudes, start, end, units, signal, mean],
    )
    const average =
        !signal && detail
            ? getSeriesAverage(amplitudes, index(detail.start), index(detail.end))
            : mean
    return (
        <output
            aria-label={signal ? 'Показатели сигнала' : 'Показатели спектра'}
            aria-live="off"
            className="flex flex-wrap items-center gap-2 rounded border px-2 py-1 tabular-nums"
        >
            <span className="font-medium">СКЗ</span>
            <span className="border-gray-10 rounded border bg-white px-2">{formatValue(rms)}</span>
            <span className="font-medium">{signal ? 'Цикл, мс' : 'Среднее'}</span>
            <span className="border-gray-10 rounded border bg-white px-2">
                {signal
                    ? cycleMs === undefined
                        ? '—'
                        : cycleFormat.format(cycleMs)
                    : formatValue(average)}
            </span>
        </output>
    )
}
