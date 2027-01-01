import {useQuery} from '@tanstack/react-query'

import {readDefectCardRules} from '@/entities/catalog'
import {queryKeys} from '@/shared/api'

/** Загружает сохранённый набор правил выбранной карточки дефекта. */
export function useCatalogReferenceDefect(itemId: number | undefined) {
    return useQuery({
        queryKey: queryKeys.catalogs.referenceDefectCardRules(itemId ?? 0),
        enabled: itemId !== undefined,
        queryFn: () => readDefectCardRules(itemId!),
        retry: false,
        staleTime: 0,
        gcTime: Infinity,
    })
}
