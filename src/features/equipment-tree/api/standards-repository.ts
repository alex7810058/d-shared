import {etalonApi} from '@/entities/etalon'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {StandardsRepository} from '../model/equipment'
import {findStandardsCatalog, parseCatalogRows, parseStandards} from '../utils/standards'

async function folders() {
    const catalogId = await diezApi.request(
        {iface: apiIfaces.catalog, method: apiMethods.getList},
        findStandardsCatalog,
    )
    if (!catalogId) return {catalogId: null, categories: []}
    const numericCatalogId = Number(catalogId)
    if (
        !/^\d+$/.test(catalogId) ||
        !Number.isSafeInteger(numericCatalogId) ||
        numericCatalogId <= 0
    )
        throw new Error('Некорректный идентификатор каталога эталонов')
    const categories = await diezApi.request(
        {
            iface: apiIfaces.catalogCategory,
            method: apiMethods.getList,
            where: `catalog_id = ${numericCatalogId}`,
        },
        parseCatalogRows,
    )
    return {catalogId: String(numericCatalogId), categories}
}

export const standardsRepository: StandardsRepository = {
    async getRecords() {
        const [groups, items] = await Promise.allSettled([folders(), etalonApi.catalog()])
        if (
            groups.status === 'rejected' &&
            (items.status === 'rejected' || !items.value.items.length)
        )
            throw groups.reason
        const {catalogId, categories} =
            groups.status === 'fulfilled' ? groups.value : {catalogId: null, categories: []}
        const rows = items.status === 'fulfilled' ? items.value.items : []
        const records = parseStandards(catalogId, categories, rows)
        if (items.status === 'rejected' && !records.length) throw items.reason
        return {
            records,
            reportOptions: items.status === 'fulfilled' ? items.value.reportOptions : undefined,
            partial: items.status === 'rejected' || groups.status === 'rejected',
        }
    },
}
