import {useQuery} from '@tanstack/react-query'
import {useState} from 'react'

import {parseAggregateConfiguration} from '@/entities/aggregate'
import {useSessionStore} from '@/entities/session'
import type {AcousticSource} from '@/features/measurement-selection'
import {getUnitList} from '@/shared/api'

import {operationsQueryKeys} from '../api/operations-query-keys'
import {
    canonicalPeriodKey,
    type CanonicalAcousticPeriod,
} from '../model/canonical-acoustics'
import {acousticFilter, fulcrumNumbers} from '../utils/acoustic-filter'
import {useCanonicalAcoustics} from './useCanonicalAcoustics'
import {useOperationsSpectraSelection} from './useOperationsSpectraSelection'

function hasSavedAcousticRecords(period: CanonicalAcousticPeriod): boolean {
    if (period.source !== 'savedMeasurements' || period.acsTypes === undefined) return true
    return [1, 2, 3].some((type) => period.acsTypes?.includes(type))
}

export function useOperationsMeasurementData(uid: number, name: string, source: AcousticSource) {
    const canonical = useCanonicalAcoustics(uid, name)
    const userId = useSessionStore((state) => state.user?.id)
    const [allPoints, setAllPoints] = useState(true)
    const [filters, setFilters] = useState<string[]>([])
    const periodItems = [
        ...new Map(
            canonical.periods
                .filter((period) => period.source === source && hasSavedAcousticRecords(period))
                .map((period) => [canonicalPeriodKey(period), period] as const),
        ).values(),
    ]
    const periodKeys = periodItems.map(canonicalPeriodKey)
    const dates = useOperationsSpectraSelection(periodKeys, {
        defaultKey: periodKeys[0],
        retainHidden: true,
    })
    const selectedPeriods = periodItems.filter((period) =>
        dates.keys.has(canonicalPeriodKey(period)),
    )
    const selectedPeriodKeys = new Set(selectedPeriods.map(canonicalPeriodKey))
    const sourceCatalogEntries = canonical.entries.filter((entry) => entry.source === source)
    const sourceEntries = sourceCatalogEntries.filter((entry) =>
        selectedPeriodKeys.has(canonicalPeriodKey(entry.period)),
    )
    const validUid = Number.isSafeInteger(uid) && uid > 0
    const fulcrumsQuery = useQuery({
        queryKey: operationsQueryKeys.fulcrums(uid, userId),
        queryFn: async () => {
            const units = await getUnitList()
            return fulcrumNumbers(parseAggregateConfiguration(units, uid).fulcrums).map(String)
        },
        enabled: source === 'archive' && validUid,
        retry: false,
    })
    const numberKeys =
        source === 'archive'
            ? (fulcrumsQuery.data ?? [])
            : [...new Set(sourceEntries.map((entry) => entry.pointNo))]
                  .sort((a, b) => a - b)
                  .map(String)
    const points = useOperationsSpectraSelection(numberKeys, {retainHidden: true})

    const measured = sourceEntries.filter((entry) => {
        const filter = acousticFilter(entry)
        if (!filter || (filters.length > 0 && !filters.includes(filter))) return false
        if (!allPoints && !points.keys.has(String(entry.pointNo))) return false
        return true
    })

    function changeFilter(filter: string, checked: boolean) {
        setFilters((current) =>
            checked ? [...new Set([...current, filter])] : current.filter((item) => item !== filter),
        )
    }

    const failureErrors = [
        ...(canonical.error ? [canonical.error] : []),
        ...canonical.errors.map((error) => new Error(error.message)),
    ]
    if (canonical.isError && failureErrors.length === 0) {
        failureErrors.push(new Error('Не удалось загрузить canonical-каталог'))
    }
    const failed = failureErrors.map((error) => ({error, refetch: canonical.refetch}))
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
        data: fulcrumsQuery.data ?? [],
        error: fulcrumsQuery.error,
        isError: fulcrumsQuery.isError,
        isPending: fulcrumsQuery.isPending,
        refetch: fulcrumsQuery.refetch,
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
        failed,
    }
}
