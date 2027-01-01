import {useQuery} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

import type {SchemeObject} from '@/entities/diagnosis'
import {queryKeys} from '@/shared/api'

import {aggregateDraftApi, type AggregateDraft} from '../api/aggregate-draft-api'
import {schemeObject} from '../utils/scheme-object'

/** Открывает карточку по свежей конфигурации и сохраняет исходный снимок до закрытия. */
export function useSchemeProperties(uid: number, target: SchemeObject) {
    const query = useQuery({
        queryKey: queryKeys.database.aggregate(uid),
        queryFn: () => aggregateDraftApi.read(uid),
        select: (rows) => aggregateDraftApi.parse(rows, uid),
        retry: false,
        staleTime: 0,
    })
    const [initial, setInitial] = useState<AggregateDraft>()
    const loaded = query.isFetchedAfterMount && !query.isFetching
    if (!initial && loaded && query.isSuccess) setInitial(query.data)
    const found = initial && schemeObject(initial, target)
    const error =
        initial && !found
            ? 'Не удалось найти выбранный объект в текущей конфигурации.'
            : !initial && loaded && query.isError
              ? 'Не удалось загрузить свойства объекта.'
              : undefined
    useEffect(() => {
        if (error) toast.error(error)
    }, [error])
    return {initial, found, error}
}
