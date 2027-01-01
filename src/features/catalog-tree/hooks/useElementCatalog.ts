import {useQuery} from '@tanstack/react-query'
import {useMemo} from 'react'

import {queryKeys} from '@/shared/api'

import {catalogQueries} from '../api/catalog-queries'
import {catalogsRepository} from '../api/catalogs-repository'
import {buildBearingTree} from '../model/build-tree'

/** Загружает каталог и его записи с общими ключами кэша приложения. */
export function useElementCatalog(type: 'bearing' | 'diag_state' | 'diag_param' | 'repair_task') {
    const catalogs = useQuery({
        queryKey: queryKeys.catalogs.list,
        queryFn: catalogsRepository.getCatalogs,
    })
    const catalogIds = catalogs.data?.filter((row) => row.type === type).map((row) => row.id) ?? []
    const itemQuery =
        type === 'diag_param' || type === 'repair_task'
            ? catalogQueries.items(catalogs.data ?? [])
            : {
                  queryKey: queryKeys.catalogs.itemsByCatalogs(catalogIds),
                  queryFn: () => catalogsRepository.getItemsByCatalogs(catalogIds),
              }
    const items = useQuery({
        ...itemQuery,
        enabled: catalogs.isSuccess && catalogIds.length > 0,
    })
    const categories = useQuery({
        ...catalogQueries.categories,
        enabled: type === 'bearing' && catalogIds.length > 0,
    })
    const visibleItems = useMemo(() => {
        const rows = items.data ?? []
        const ids = new Set(catalogs.data?.filter((row) => row.type === type).map((row) => row.id))
        const hiddenItems = new Map<number, ReadonlySet<number>>()
        if (type === 'bearing' && categories.data) {
            for (const id of ids) {
                const tree = buildBearingTree(
                    categories.data.filter((row) => row.catalog_id === id),
                    rows.filter((row) => row.catalog_id === id),
                )
                hiddenItems.set(id, tree.hiddenItemIds)
            }
        }
        return rows.filter(
            (row) =>
                ids.has(row.catalog_id) &&
                !row.deleted_at &&
                !hiddenItems.get(row.catalog_id)?.has(row.id),
        )
    }, [type, catalogs.data, items.data, categories.data])
    return {
        catalogs: catalogs.data ?? [],
        items: visibleItems,
        loading: catalogs.isPending || (catalogIds.length > 0 && items.isPending),
        error: catalogs.isError || items.isError,
        retry: () => {
            void catalogs.refetch()
            if (catalogIds.length) void items.refetch()
        },
    }
}
