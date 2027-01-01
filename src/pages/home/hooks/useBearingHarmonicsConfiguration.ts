import {useQuery} from '@tanstack/react-query'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {getBearingHarmonicsConfiguration} from '../api/bearing-harmonics-repository'

/** Загружает общую для графика и окна частот конфигурацию подшипников агрегата. */
export function useBearingHarmonicsConfiguration(uid: number, enabled: boolean) {
    return useQuery({
        queryKey: queryKeys.home.bearingHarmonicsConfiguration(uid),
        queryFn: async ({signal}) => {
            try {
                const config = await getBearingHarmonicsConfiguration(uid)
                if (!signal.aborted && config.catalogUnavailable)
                    toast.error('Не удалось загрузить каталог подшипников')
                return config
            } catch (error) {
                if (!signal.aborted) toast.error('Не удалось загрузить параметры подшипника')
                throw error
            }
        },
        enabled,
        staleTime: 0,
        retry: false,
    })
}
