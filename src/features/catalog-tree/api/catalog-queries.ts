import type {QueryClient, QueryFunctionContext} from '@tanstack/react-query'

import type {Catalog, CatalogCategory} from '@/entities/catalog'
import {queryKeys} from '@/shared/api'

import {catalogsRepository} from './catalogs-repository'

export const catalogQueries = {
    list: {
        queryKey: queryKeys.catalogs.list,
        queryFn: () => catalogsRepository.getCatalogs(),
        retry: false,
    },
    categories: {
        queryKey: queryKeys.catalogs.categories(),
        queryFn: async (context: QueryFunctionContext) => {
            const categories = await catalogsRepository.getCategories()
            if (!context.signal.aborted) {
                context.client.setQueryData<CatalogCategory[]>(
                    queryKeys.catalogs.confirmedBearingCategories,
                    (confirmed) => {
                        if (!confirmed?.length) return undefined
                        const loadedIds = new Set(categories.map(({id}) => id))
                        return confirmed.filter(({id}) => !loadedIds.has(id))
                    },
                )
            }
            return categories
        },
        retry: false,
    },
    // Обе вкладки используют общий кэш, в том числе при сохранении рекомендаций.
    items: (catalogs: Catalog[]) => {
        const ids = catalogs
            .filter(({type}) => type === 'diag_param' || type === 'repair_task')
            .map(({id}) => id)
        return {
            queryKey: queryKeys.catalogs.itemsByCatalogs(ids),
            queryFn: () => catalogsRepository.getItemsByCatalogs(ids),
            gcTime: Infinity,
        }
    },
    itemBases: (catalogId: number | null) => ({
        queryKey: queryKeys.catalogs.itemBases(catalogId),
        queryFn: () =>
            catalogId === null ? Promise.resolve([]) : catalogsRepository.getItemBases(catalogId),
        enabled: catalogId !== null,
        staleTime: Infinity,
        gcTime: Infinity,
        retry: false,
    }),
}

/** Готовит первую вкладку «Подшипники». Остальные элементы запрашиваются при открытии вкладок. */
export async function prefetchCatalogs(client: QueryClient) {
    await Promise.all([
        client.fetchQuery(catalogQueries.list).then(
            (catalogs) => {
                const bearing = catalogs.find((catalog) => catalog.type === 'bearing')
                if (bearing) return client.prefetchQuery(catalogQueries.itemBases(bearing.id))
            },
            () => undefined,
        ),
        client.prefetchQuery(catalogQueries.categories),
    ])
}
