import {useInfiniteQuery, useQueries, useQuery} from '@tanstack/react-query'
import {useState, type Dispatch, type SetStateAction} from 'react'

import {parseAggregateConfiguration} from '@/entities/aggregate'
import {getUnitList, queryKeys} from '@/shared/api'

import {
    getAcousticPeriods,
    hasSavedAcousticRecords,
    readAcousticRecords,
} from '../api/spectra-repository'
import type {SpectraEntry} from '../model/spectra'
import {
    acousticFilter,
    acousticPeriodKey,
    acousticRecordKey,
    getFulcrumNumbers,
    type SpectraSelection,
} from '../utils/utils'
import {useSpectraSelection} from './useSpectraSelection'

const from = '0001-01-01T00:00:00Z'
const till = '9999-12-31T23:59:59.999999Z'

export type SpectraFilters = {
    dates: SpectraSelection | null
    points: SpectraSelection | null
    allPoints: boolean
    filters: string[]
}

export const initialSpectraFilters: SpectraFilters = {
    dates: null,
    points: null,
    allPoints: true,
    filters: [],
}

/** Загружает измерения и отбирает записи по фильтрам источника. */
export function useSpectraData(
    uid: number,
    name: string,
    unitId?: string,
    state?: [SpectraFilters, Dispatch<SetStateAction<SpectraFilters>>],
) {
    const localState = useState(initialSpectraFilters)
    const [selection, setSelection] = state ?? localState
    const {allPoints, filters} = selection

    function updateSelection(
        key: 'dates' | 'points',
        action: SetStateAction<SpectraSelection | null>,
    ) {
        setSelection((current) => ({
            ...current,
            [key]: typeof action === 'function' ? action(current[key]) : action,
        }))
    }
    const id = unitId ?? uid
    const periods = useInfiniteQuery({
        queryKey: queryKeys.home.acousticPeriods(id, from, till),
        queryFn: ({pageParam}) => getAcousticPeriods(id, from, till, pageParam),
        initialPageParam: 0,
        getNextPageParam: (lastPage) => lastPage.nextOffset,
        retry: false,
    })
    const fulcrums = useQuery({
        queryKey: queryKeys.equipment.units,
        queryFn: getUnitList,
        select: (units) => getFulcrumNumbers(parseAggregateConfiguration(units, uid).fulcrums),
        enabled: unitId === undefined,
        retry: false,
    })
    const periodItems = [
        ...new Map(
            periods.data?.pages
                .flatMap((page) => page.items)
                .filter(
                    (period) =>
                        period.source === 'archive' || hasSavedAcousticRecords(period.acsTypes),
                )
                .map((period) => [acousticPeriodKey(period), period]),
        ).values(),
    ]
    const periodKeys = periodItems.map(acousticPeriodKey)
    const dates = useSpectraSelection(periodKeys, {
        defaultKey: periodKeys[0],
        retainHidden: true,
        state: [selection.dates, (action) => updateSelection('dates', action)],
    })
    const selectedPeriods = periodItems.filter((period) =>
        dates.keys.has(acousticPeriodKey(period)),
    )

    const queries = useQueries({
        queries: selectedPeriods.map((period) => ({
            queryKey: queryKeys.home.acousticRecords(
                id,
                period.ts,
                period.objectIdKnown,
                period.objectId,
            ),
            queryFn: ({signal}: {signal: AbortSignal}) => readAcousticRecords(uid, period, signal),
            retry: false,
        })),
    })
    const numberKeys = (
        unitId === undefined
            ? (fulcrums.data ?? [])
            : [
                  ...new Set(
                      queries.flatMap((query) =>
                          (query.data ?? []).map((record) => record.pointNo),
                      ),
                  ),
              ].sort((a, b) => a - b)
    ).map(String)
    const points = useSpectraSelection(numberKeys, {
        retainHidden: true,
        state: [selection.points, (action) => updateSelection('points', action)],
    })
    const entries = new Map<string, SpectraEntry>()
    for (const [index, period] of selectedPeriods.entries()) {
        for (const record of queries[index]?.data ?? []) {
            const filter = acousticFilter(record)
            if (!filter || (filters.length > 0 && !filters.includes(filter))) continue
            if (!allPoints && !points.keys.has(String(record.pointNo))) continue
            const key = acousticRecordKey(id, record)
            entries.set(key, {...record, key, period, uid, aggregateName: name})
        }
    }

    function changeFilter(filter: string, checked: boolean) {
        setSelection((current) => ({
            ...current,
            filters: checked
                ? [...new Set([...current.filters, filter])]
                : current.filters.filter((item) => item !== filter),
        }))
    }

    return {
        periods,
        periodItems,
        dates,
        fulcrums,
        saved: unitId !== undefined,
        numberKeys,
        allPoints,
        setAllPoints: (checked: boolean) =>
            setSelection((current) => ({...current, allPoints: checked})),
        points,
        filters,
        changeFilter,
        clearFilters: () => setSelection((current) => ({...current, filters: []})),
        measured: [...entries.values()],
        hasDates: selectedPeriods.length > 0,
        pending: queries.some((query) => query.isPending),
        failed: queries.filter((query) => query.isError),
    }
}
