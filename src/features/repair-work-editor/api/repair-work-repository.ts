import {z} from 'zod'

import type {CatalogCategory, CatalogItem} from '@/entities/catalog'
import {parseItems} from '@/features/catalog-tree'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

export const repairWorkRepository = {
    capabilities: () =>
        diezApi.request(
            {iface: apiIfaces.diaes, method: apiMethods.getCapabilities},
            (response) => {
                const capabilities = z
                    .object({
                        methods: z.record(z.string(), z.unknown()),
                        repairWorkUpdatesById: z.boolean().optional(),
                        repairWorkExpectedName: z.boolean().optional(),
                        catalogItemExpectedVersion: z.boolean().optional(),
                    })
                    .safeParse(response).data
                const methods = capabilities?.methods
                return {
                    checkName: capabilities?.repairWorkExpectedName === true,
                    checkVersion: capabilities?.catalogItemExpectedVersion === true,
                    editCode:
                        capabilities?.repairWorkUpdatesById === true &&
                        methods?.[apiMethods.saveRepairWorkByCode] === true,
                    branch: methods?.[apiMethods.deleteRepairWorkBranch] === true,
                    remove: methods?.[apiMethods.deleteRepairWork] === true,
                }
            },
        ),
    removeBranch: (item: CatalogItem, works: CatalogItem[]) => {
        const expectedWorks = works.map(({id, ciid, name}) => ({id, ciid, name}))
        const ids = new Set(works.map((row) => row.id))
        return diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.deleteRepairWorkBranch,
                data: {catalogItemId: item.id, expectedCode: item.ciid, expectedWorks},
            },
            (value) => {
                const result = z
                    .object({
                        catalogItemId: z.literal(item.id),
                        code: z.literal(item.ciid),
                        deleted: z.literal(true),
                        deletedIds: z.array(z.int().positive()),
                        refreshPublished: z.boolean(),
                    })
                    .safeParse(value).data
                if (
                    !result ||
                    result.deletedIds.length !== ids.size ||
                    new Set(result.deletedIds).size !== ids.size ||
                    result.deletedIds.some((id) => !ids.has(id))
                )
                    throw new Error(
                        'Сервер не подтвердил удаление всей ветки. Проверьте справочник.',
                    )
                return {...item, refreshFailed: !result.refreshPublished}
            },
        )
    },
    remove: (item: CatalogItem, checkName: boolean) =>
        diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.deleteRepairWork,
                data: {
                    catalogItemId: item.id,
                    expectedCode: item.ciid,
                    ...(checkName ? {expectedName: item.name} : {}),
                },
            },
            (response) => {
                const result = z.object({
                    catalogItemId: z.literal(item.id),
                    code: z.literal(item.ciid),
                    deleted: z.literal(true),
                })
                if (!result.safeParse(response).success)
                    throw new Error('API не подтвердил удаление ремонтной работы')
                return item
            },
        ),
    saveByCode: (item: CatalogItem, code: string, name: string, checkName: boolean) =>
        diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.saveRepairWorkByCode,
                data: {
                    catalogItemId: item.id,
                    expectedCode: item.ciid,
                    ...(checkName ? {expectedName: item.name} : {}),
                    code,
                    name,
                },
            },
            (response) => {
                const [saved] = parseItems([response])
                if (
                    !saved ||
                    !Number.isSafeInteger(saved.id) ||
                    saved.id <= 0 ||
                    saved.id !== item.id ||
                    saved.catalog_id !== item.catalog_id ||
                    saved.parent_id !== item.parent_id ||
                    saved.deleted_at !== null ||
                    saved.ciid !== code ||
                    saved.name !== `${code}. ${name}`
                )
                    throw new Error('API не подтвердил сохранение работы по новому коду')
                return saved
            },
        ),
    create: (root: CatalogCategory, code: string, name: string) => {
        const storedName = `${code}. ${name}`
        return diezApi.request(
            {
                iface: apiIfaces.catalogItem,
                method: apiMethods.create,
                data: {
                    catalog_id: root.catalog_id,
                    parent_id: root.id,
                    ciid: code,
                    name: storedName,
                    path: `${root.path || root.name}/${storedName}`,
                    order_index: 0,
                },
            },
            (response) => {
                const [saved] = parseItems([response])
                if (
                    !saved ||
                    saved.id <= 0 ||
                    saved.catalog_id !== root.catalog_id ||
                    saved.parent_id !== root.id ||
                    saved.ciid !== code ||
                    saved.name !== storedName
                )
                    throw new Error('API не подтвердил создание ремонтной работы')
                return saved
            },
        )
    },
    updateName: (item: CatalogItem, name: string, checkVersion: boolean) =>
        diezApi.request(
            {
                iface: apiIfaces.catalogItem,
                method: apiMethods.update,
                data: {
                    id: item.id,
                    name,
                    ...(checkVersion ? {expected: {name: item.name, ciid: item.ciid}} : {}),
                },
            },
            (response) => {
                if (
                    !response ||
                    typeof response !== 'object' ||
                    Array.isArray(response) ||
                    !('id' in response) ||
                    response.id !== item.id ||
                    !('catalog_id' in response) ||
                    response.catalog_id !== item.catalog_id ||
                    !('ciid' in response) ||
                    response.ciid !== item.ciid ||
                    !('name' in response) ||
                    response.name !== name
                )
                    throw new Error('API не подтвердил изменение названия работы')
                return {...item, name}
            },
        ),
}
