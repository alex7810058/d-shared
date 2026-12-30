import {useState} from 'react'

import {useSpectraSelection} from '@/features/measurement-selection/hooks/useSpectraSelection'
import type {AcousticSource} from '@/features/measurement-selection/model/spectra'
import {acousticFilter} from '@/features/measurement-selection/utils/utils'

import type {CanonicalAcousticPeriod} from '../model/canonical-acoustics'
import {useCanonicalAcoustics} from './useCanonicalAcoustics'

function measurementPeriodKey(period: CanonicalAcousticPeriod): string {
    return JSON.stringify([period.ts, period.objectId])
}

function hasSavedAcousticRecords(period: CanonicalAcousticPeriod): boolean {
    if (period.source === 'archive') return true
    if (period.acsTypes === undefined) return true
    return [1, 2, 3].some((type) => period.acsTypes?.includes(type))
}

/** Адаптирует canonical UID-каталог к data-shape MeasurementSelection. */
export function useOperationsMeasurementData(
    uid: number,
    name: string,
    source: AcousticSource,
) {
    const canonical = useCanonicalAcoustics(uid, name)
    const [allPoints, setAllPoints] = useState(true)
    const [filters, setFilters] = useState<string[]>([])

    const periodItems = [
        ...new Map(
            canonical.periods
                .filter((period) => period.source === source && hasSavedAcousticRecords(period))
                .map((period) => [measurementPeriodKey(period), period]),
        ).values(),
    ]
    const periodKeys = periodItems.map(measurementPeriodKey)
    const dates = useSpectraSelection(periodKeys, {
        defaultKey: periodKeys[0],
        retainHidden: true,
    })
    const selectedPeriods = periodItems.filter((period) =>
        dates.keys.has(measurementPeriodKey(period)),
    )
    const selectedPeriodKeys = new Set(selectedPeriods.map(measurementPeriodKey))
    const sourceCatalogEntries = canonical.entries.filter((entry) => entry.source === source)
    const sourceEntries = sourceCatalogEntries.filter((entry) =>
        selectedPeriodKeys.has(measurementPeriodKey(entry.period)),
    )
    const numberKeyEntries =
        source === 'savedMeasurements' ? sourceEntries : sourceCatalogEntries
    const pointNumbers = numberKeyEntries
        .map((entry) => entry.pointNo)
        .filter((point): point is number => typeof point === 'number')
    const numberKeys = [...new Set<number>(pointNumbers)].sort((a, b) => a - b).map(String)
    const points = useSpectraSelection(numberKeys, {retainHidden: true})

    const measured = sourceEntries.filter((entry) => {
        const filter = acousticFilter(entry)
        if (!filter || (filters.length > 0 && !filters.includes(filter))) return false
        if (!allPoints && !points.keys.has(String(entry.pointNo))) return false
        return true
    })

    function changeFilter(filter: string, checked: boolean) {
        setFilters((current) =>
            checked
                ? [...new Set([...current, filter])]
                : current.filter((item) => item !== filter),
        )
    }

    const periods = {
        isError: canonical.isError,
        isPending: canonical.isPending,
        isFetchNextPageError: false,
        hasNextPage: false,
        isFetching: canonical.isFetching,
        isFetchingNextPage: false,
        refetch: canonical.refetch,
        fetchNextPage: canonical.refetch,
    }
    const fulcrums = {
        data: numberKeys,
        isError: false,
        isPending: canonical.isPending,
        refetch: canonical.refetch,
    }

    return {
        canonical,
        periods,
        periodItems,
        dates,
        fulcrums,
        saved: source === 'savedMeasurements',
        numberKeys,
        allPoints,
        setAllPoints,
        points,
        filters,
        changeFilter,
        clearFilters: () => setFilters([]),
        measured,
        hasDates: selectedPeriods.length > 0,
        pending: canonical.isPending || canonical.isFetching,
        failed: canonical.error ? [{refetch: canonical.refetch}] : [],
    }
}
