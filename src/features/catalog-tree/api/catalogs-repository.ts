// Общий список категорий фильтруется на клиенте.
// Фильтрация catalog_item по catalog_id проверена на рабочем API.

import type {Catalog, CatalogCategory, CatalogItem, CatalogItemBase} from '@/entities/catalog'
import {apiIfaces, apiMethods, catalogItemsFilter, diezApi} from '@/shared/api'

import {parseParameterRuleTargets} from '../model/parameter-rule-targets'
import {parseCatalogs, parseCategories, parseItemBases, parseItems} from '../model/parsers'

export const catalogsRepository = {
    /** Получает связи параметров с целями правил одним запросом для всех групп. */
    getParameterRuleTargets: () =>
        diezApi.request(
            {iface: apiIfaces.hub, method: apiMethods.getDiagnosticReferenceStateGraph, data: {}},
            parseParameterRuleTargets,
        ),

    /** Список всех каталогов: bearing, diag_state, diag_param, repair_task, unit_template. */
    getCatalogs: (): Promise<Catalog[]> =>
        diezApi.request({iface: apiIfaces.catalog, method: apiMethods.getList}, parseCatalogs),

    /** Все категории. Фильтрация по catalog_id — на клиенте. */
    getCategories: (): Promise<CatalogCategory[]> =>
        diezApi.request(
            {iface: apiIfaces.catalogCategory, method: apiMethods.getList},
            parseCategories,
        ),

    /** Элементы заданных каталогов; пустой список не создаёт запрос ко всем каталогам. */
    getItemsByCatalogs: (ids: number[]): Promise<CatalogItem[]> => {
        if (!ids.length) return Promise.resolve([])
        return diezApi.request(
            {
                iface: apiIfaces.catalogItem,
                method: apiMethods.getList,
                where: catalogItemsFilter(ids),
            },
            parseItems,
        )
    },

    /** Загружает плоские записи только указанного каталога. */
    getItemBases: (catalogId: number): Promise<CatalogItemBase[]> => {
        if (!Number.isSafeInteger(catalogId) || catalogId <= 0)
            throw Error('Некорректный идентификатор каталога')
        return diezApi.request(
            {
                iface: apiIfaces.catalogItemBase,
                method: apiMethods.getList,
                where: `catalog_id = ${catalogId}`,
            },
            parseItemBases,
        )
    },
}
