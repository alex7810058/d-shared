import type {CatalogItem, CatalogItemBase} from '@/entities/catalog'
import type {catalogTabs} from '@/shared/config/routes'

/** Четыре вкладки страницы «Справочники». */
export type CatalogsTab = (typeof catalogTabs)[number]

/** Вкладки, которые используют общее дерево справочников. */
export type CatalogTreeTab = Exclude<CatalogsTab, 'defects'>

/**
 * Узел дерева. Лист (`kind: 'item'`) — подшипник, дефект, диагностический
 * параметр или ремонтная работа. Папкой может быть фирма, категория подшипников
 * или ветка работ. Ветка может представлять отдельную ремонтную работу.
 */
export type CatalogNode = {
    id: string
    name: string
    kind: 'folder' | 'item'
    children: CatalogNode[]
    /** Исходная запись, если узел представляет запись справочника. */
    item: CatalogItem | CatalogItemBase | null
    /** Число листьев под узлом (для отображения счётчика у фирм). */
    itemCount: number
    /** Идентификатор справочного вида подшипника для папки вида. */
    bearingTypeId?: number
    bearingParentCategoryId?: number
    /** ID категории подшипников, в которую можно добавить запись. */
    bearingCategoryId?: number
}

/**
 * Состояние загрузки дерева. `partial` — часть запросов упала, но
 * остальные данные удалось показать (например, категории пришли,
 * а элементы — нет).
 */
export type CatalogsTreeState = 'loading' | 'error' | 'partial' | 'empty' | 'ready'

/** Результат построения дерева. */
export type BuildTreeResult = {
    nodes: CatalogNode[]
    partial: boolean
}
