import {useQuery} from '@tanstack/react-query'
import {useEffect} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {getCreationAggregate} from '../../../api/creation-source-repository'

/** Загружает опоры для списка и оставляет ручной ввод доступным при сбое. */
export function useCalculationFulcrumOptions(uid: number, enabled: boolean) {
    const aggregate = useQuery({
        queryKey: queryKeys.routesEditor.creationAggregate(uid),
        queryFn: () => getCreationAggregate(uid),
        enabled,
        retry: false,
    })
    useEffect(() => {
        if (enabled && aggregate.isError)
            toast.error('Не удалось загрузить список опор. Укажите номер вручную.')
    }, [enabled, aggregate.isError])
    return {
        loading: aggregate.isPending,
        options: aggregate.isError ? [] : (aggregate.data?.fulcrumNumbers ?? []),
    }
}
