import type {JsonValue} from '@/shared/api/json'

/** Типы каталогов, с которыми работает UI справочников. */
export type CatalogType =
    | 'bearing'
    | 'diag_state'
    | 'diag_param'
    | 'repair_task'
    | 'unit_template'
    | 'route'

/**
 * Каталог верхнего уровня. Соответствует строке из catalog.getList.
 * `cid` — строковый идентификатор каталога, по суффиксу которого
 * (например `_DS_MAIN` / `_DS_EXTRA`) определяется вид дефектов.
 */
export type Catalog = {
    id: number
    type: CatalogType
    cid: string | null
    name: string | null
    description: string | null
    is_editable_by_user: boolean
}

/**
 * Категория каталога: фирма подшипников, папка дефектов, уровень эталона.
 * Соответствует строке из catalog_category.getList.
 */
export type CatalogCategory = {
    id: number
    catalog_id: number
    parent_id: number | null
    name: string
    path: string | null
    ciid: string | null
    order_index: number
    deleted_at: string | null
}

/**
 * Элемент каталога (catalog_item): подшипник, дефект, диагностический
 * параметр, ремонтная работа, эталон агрегата. `details` — свободный
 * JSON с конфигурацией, структура зависит от типа каталога и
 * проверяется парсерами конкретной фичи.
 */
export type CatalogItem = {
    id: number
    catalog_id: number
    catalog_category_id: number | null
    parent_id: number | null
    name: string
    path: string | null
    ciid: string | null
    details: JsonValue
    order_index: number
    deleted_at: string | null
}

/**
 * Плоский элемент каталога (catalog_item_base) — подшипники и другие
 * записи, у которых нет отдельной строки в catalog_category.
 */
export type CatalogItemBase = {
    id: number
    ciid?: string | null
    catalog_id: number
    parent_id: number | null
    name: string
    path: string | null
    details: JsonValue
    order_index: number
    deleted_at: string | null
}
