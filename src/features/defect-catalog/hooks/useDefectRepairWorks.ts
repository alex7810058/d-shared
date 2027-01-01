import type {Catalog, CatalogCategory} from '@/entities/catalog'
import {useElementCatalog} from '@/features/catalog-tree'

export type DefectRepairWorks = ReturnType<typeof useDefectRepairWorks>

/** Для создания нужна корневая категория. Существующую работу можно изменить по ID. */
export function useDefectRepairWorks(
    catalogs: Catalog[] | undefined,
    categories: CatalogCategory[] | undefined,
    allowCreation: boolean,
) {
    const repairs = useElementCatalog('repair_task')
    const catalog = catalogs?.find(
        (row) => row.type === 'repair_task' && row.cid === '_ALL' && row.is_editable_by_user,
    )
    const root =
        allowCreation && catalog && !repairs.loading && !repairs.error
            ? categories?.find(
                  (row) =>
                      row.catalog_id === catalog.id &&
                      row.parent_id === null &&
                      row.name === '_ALL' &&
                      !row.deleted_at,
              )
            : undefined
    return {
        items: repairs.items,
        loading: repairs.loading,
        error: repairs.error,
        editableCatalogId: !repairs.loading && !repairs.error ? catalog?.id : undefined,
        creation: root && {
            root,
            works: repairs.items,
        },
    }
}
