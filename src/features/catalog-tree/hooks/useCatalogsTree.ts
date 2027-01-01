// Загружает данные для текущей вкладки и строит дерево. Подшипники загружаются
// по catalog_id. Для параметров и рекомендаций загружается общий список этих двух каталогов.

import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'
import {useEffect, useMemo} from 'react'

import type {Catalog, CatalogCategory, CatalogItemBase} from '@/entities/catalog'
import {queryKeys} from '@/shared/api'

import {catalogQueries} from '../api/catalog-queries'
import {
    buildBearingTree,
    buildDiagnosticParamsTree,
    buildRepairWorksTree,
} from '../model/build-tree'
import type {BuildTreeResult, CatalogsTreeState, CatalogTreeTab} from '../model/types'

const TAB_TO_TYPE = {
    bearings: 'bearing',
    'diagnostic-params': 'diag_param',
    'repair-works': 'repair_task',
} as const satisfies Record<CatalogTreeTab, Catalog['type']>

function bearingTreeForCatalog(
    catalogId: number,
    categories: CatalogCategory[] = [],
    items: CatalogItemBase[] = [],
    confirmedCategories: CatalogCategory[] = [],
) {
    const loaded = categories.filter((category) => category.catalog_id === catalogId)
    const loadedIds = new Set(loaded.map(({id}) => id))
    const confirmed = confirmedCategories.filter(
        (category) => category.catalog_id === catalogId && !loadedIds.has(category.id),
    )
    return {
        ...buildBearingTree(
            [...loaded, ...confirmed],
            items.filter((item) => item.catalog_id === catalogId),
        ),
        showingConfirmedBearingCategories: confirmed.some((category) => !category.deleted_at),
    }
}

export function useCatalogsTree(tab: CatalogTreeTab) {
    const client = useQueryClient()
    const catalogs = useQuery(catalogQueries.list)

    const catalogType = TAB_TO_TYPE[tab]
    const catalog = catalogs.data?.find((c) => c.type === catalogType) ?? null

    const isBearings = tab === 'bearings'

    const categories = useQuery({
        ...catalogQueries.categories,
        enabled: !!catalog,
    })
    const confirmedBearingCategories = useQuery<CatalogCategory[]>({
        queryKey: queryKeys.catalogs.confirmedBearingCategories,
        queryFn: skipToken,
    })

    const items = useQuery({
        ...catalogQueries.items(catalogs.data ?? []),
        staleTime: Infinity,
        retry: false,
        enabled: !!catalog && !isBearings,
    })

    const itemBases = useQuery(catalogQueries.itemBases(isBearings ? (catalog?.id ?? null) : null))

    // Диагностика: показать реальную причину падения парсера, а не молчаливый 'error'.
    useEffect(() => {
        if (catalogs.error) console.error('[catalogs] catalog.getList failed:', catalogs.error)
        if (categories.error) {
            console.error('[catalogs] catalog_category.getList failed:', categories.error)
        }
        if (items.error) console.error('[catalogs] catalog_item.getList failed:', items.error)
        if (itemBases.error) {
            console.error('[catalogs] catalog_item_base.getList failed:', itemBases.error)
        }
    }, [catalogs.error, categories.error, items.error, itemBases.error])

    // В общем списке коды разных справочников могут совпадать.
    const catalogItems = useMemo(
        () =>
            isBearings || !catalog
                ? undefined
                : items.data?.filter((item) => item.catalog_id === catalog.id && !item.deleted_at),
        [catalog, isBearings, items.data],
    )
    const tree = useMemo<BuildTreeResult & {showingConfirmedBearingCategories?: boolean}>(() => {
        if (!catalog) return {nodes: [], partial: false}

        if (isBearings)
            return bearingTreeForCatalog(
                catalog.id,
                categories.data,
                itemBases.data,
                confirmedBearingCategories.data,
            )

        if (tab === 'repair-works') {
            const categoriesForCatalog = (categories.data ?? []).filter(
                (category) => category.catalog_id === catalog.id,
            )
            return buildRepairWorksTree(categoriesForCatalog, catalogItems ?? [])
        }

        return buildDiagnosticParamsTree(catalogItems ?? [])
    }, [
        catalog,
        isBearings,
        tab,
        categories.data,
        confirmedBearingCategories.data,
        catalogItems,
        itemBases.data,
    ])
    const {showingConfirmedBearingCategories} = tree

    const loading =
        catalogs.isPending ||
        (!!catalog &&
            (categories.isPending || (isBearings ? itemBases.isPending : items.isPending)))
    const error =
        catalogs.isError || categories.isError || (isBearings ? itemBases.isError : items.isError)
    const hasBearingFirms = isBearings && tree.nodes.length > 0

    const state: CatalogsTreeState =
        loading && !hasBearingFirms
            ? 'loading'
            : error && tree.nodes.length === 0
              ? 'error'
              : loading || error || tree.partial || showingConfirmedBearingCategories
                ? 'partial'
                : tree.nodes.length === 0
                  ? 'empty'
                  : 'ready'

    const repairWorkCatalog = tab === 'repair-works' && catalog ? catalog.id : null

    return {
        nodes: tree.nodes,
        diagnosticItems: tab === 'diagnostic-params' ? catalogItems : undefined,
        bearingItems: isBearings ? itemBases.data : undefined,
        showingConfirmedBearingCategories,
        state,
        catalogId: catalog?.id ?? null,
        canEditCatalog: catalog?.is_editable_by_user === true,
        // После мутации кэш может обновиться до того, как изменения появятся в дереве.
        readBearingNodes: () =>
            isBearings && catalog
                ? bearingTreeForCatalog(
                      catalog.id,
                      client.getQueryData(catalogQueries.categories.queryKey),
                      client.getQueryData(catalogQueries.itemBases(catalog.id).queryKey),
                      client.getQueryData(queryKeys.catalogs.confirmedBearingCategories),
                  ).nodes
                : [],
        repairItems: repairWorkCatalog !== null && !items.isError ? catalogItems : undefined,
        repairWorkRoot:
            repairWorkCatalog !== null && items.data
                ? categories.data?.find(
                      (category) =>
                          category.catalog_id === repairWorkCatalog &&
                          category.parent_id === null &&
                          category.name === '_ALL' &&
                          !category.deleted_at,
                  )
                : undefined,
    }
}
