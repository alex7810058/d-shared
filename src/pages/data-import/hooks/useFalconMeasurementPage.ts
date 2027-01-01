import {useQuery} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {falconReceptionApi, falconRecordsPageSize} from '../api/falcon-reception'

/** Загружает страницу измерений текущего набора Falcon и управляет её сменой. */
export function useFalconMeasurementPage(source: Parameters<typeof falconReceptionApi.records>[0]) {
    const {receptionId, measurementCount, selectedAggregates} = source
    const [offset, setOffset] = useState(0)
    const page = useQuery({
        queryKey: queryKeys.dataImport.falconMeasurements(receptionId, offset, selectedAggregates),
        queryFn: () => falconReceptionApi.records(source, offset),
        retry: false,
        gcTime: 0,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    })
    const {isError, errorUpdatedAt} = page
    useEffect(() => {
        if (isError)
            toast.error('Не удалось открыть список измерений Falcon', {
                id: 'falcon-measurement-list',
            })
    }, [isError, errorUpdatedAt])

    const last = Math.min(offset + falconRecordsPageSize, measurementCount)
    return {
        records: page.data?.records ?? [],
        isFetching: page.isFetching,
        multiplePages: measurementCount > falconRecordsPageSize,
        first: offset + 1,
        last,
        hasPrevious: offset > 0,
        hasNext: last < measurementCount,
        previous: () => setOffset(offset - falconRecordsPageSize),
        next: () => setOffset(offset + falconRecordsPageSize),
    }
}
