import {useQuery} from '@tanstack/react-query'
import {useEffect} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {standardPreviewRepository} from '../../../api/standard-preview-repository'

const unavailable = 'Не удалось загрузить опоры из конфигурации. Укажите номер вручную.'

/** Загружает реальные номера опор для выбора, сохраняя ручной ввод при отказе конфигурации. */
export function useStd500Fulcrums(uid: number, enabled: boolean) {
    const query = useQuery({
        queryKey: queryKeys.routesEditor.std500Fulcrums(uid),
        queryFn: () => standardPreviewRepository.getFulcrums(uid),
        enabled,
        retry: false,
    })
    useEffect(() => {
        if (enabled && query.isError) toast.warning(unavailable)
    }, [enabled, query.isError])
    return {
        numbers: query.isSuccess ? query.data : [],
        message: query.isError
            ? unavailable
            : query.isPending
              ? 'Загрузка опор из конфигурации…'
              : '',
    }
}
