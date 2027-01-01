import type {CatalogCategory, CatalogItemBase} from '@/entities/catalog'
import {useSessionStore} from '@/entities/session'
import {parseCategories, parseItemBases} from '@/features/catalog-tree'
import {apiIfaces, apiMethods, diezApi, RequestContextChangedError} from '@/shared/api'

import type {BearingDto} from '../model/types'

function parseCreatedId(data: unknown): number {
    if (data === null || typeof data !== 'object' || !('id' in data)) {
        throw new Error('Некорректный ответ API: ожидался id созданной записи')
    }
    const id = typeof data.id === 'string' ? Number(data.id) : data.id
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) {
        throw new Error('Некорректный ответ API: id созданной записи должен быть числом')
    }
    return id
}

function parseCreatedBearing(data: unknown, catalogId: number) {
    const id = parseCreatedId(data)
    try {
        const [item] = parseItemBases([data])
        if (
            item &&
            item.id === id &&
            item.catalog_id === catalogId &&
            !item.deleted_at &&
            item.details &&
            typeof item.details === 'object' &&
            !Array.isArray(item.details) &&
            Object.keys(item.details).length > 0
        )
            return {id, item}
    } catch {
        // Сервер может вернуть только идентификатор, а строку загрузит справочник.
    }
    return {id}
}

function createItem(dto: BearingDto) {
    return diezApi.request(
        {
            iface: apiIfaces.catalogItem,
            method: apiMethods.create,
            data: {...dto, ciid: `${dto.catalog_id}_${Date.now()}`},
        },
        (data) => parseCreatedBearing(data, dto.catalog_id),
    )
}

function markDeleted(iface: string, id: number): Promise<string> {
    return diezApi.request(
        {iface, method: apiMethods.update, data: {id, deleted_at: new Date().toISOString()}},
        (data) => {
            if (
                !data ||
                typeof data !== 'object' ||
                !('id' in data) ||
                (data.id !== id && data.id !== String(id)) ||
                !('deleted_at' in data) ||
                typeof data.deleted_at !== 'string' ||
                !data.deleted_at
            )
                throw new Error('API не подтвердил удаление записи')
            return data.deleted_at
        },
    )
}

export const bearingRepository = {
    removeFolder: (id: number) => markDeleted(apiIfaces.catalogCategory, id),
    renameFirm: ({id, name}: {id: number; name: string}): Promise<string> =>
        diezApi.request(
            {iface: apiIfaces.catalogCategory, method: apiMethods.update, data: {id, name}},
            (data) => {
                if (
                    parseCreatedId(data) !== id ||
                    !data ||
                    typeof data !== 'object' ||
                    !('name' in data) ||
                    typeof data.name !== 'string'
                ) {
                    throw new Error('API не подтвердил изменение названия фирмы')
                }
                return data.name
            },
        ),
    create: (dto: BearingDto) => createItem(dto),

    createType: async ({
        name,
        catalogId,
        firmId,
    }: {
        name: string
        catalogId: number
        firmId: number
    }) => {
        const data = {
            name,
            catalog_id: catalogId,
            parent_id: firmId,
            ciid: `${catalogId}_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            details: null,
        }
        return diezApi.request(
            {iface: apiIfaces.catalogItem, method: apiMethods.create, data},
            (row) => {
                const [saved] = parseItemBases([row])
                if (
                    !saved ||
                    saved.id <= 0 ||
                    saved.catalog_id !== catalogId ||
                    saved.parent_id !== firmId ||
                    saved.details !== null ||
                    saved.deleted_at
                ) {
                    throw new Error('API не подтвердил создание вида подшипника')
                }
                return saved
            },
        )
    },

    createFolder: ({
        name,
        catalogId,
        parentId,
    }: {
        name: string
        catalogId: number
        parentId: number | null
    }): Promise<{id: number; category: CatalogCategory}> => {
        const data = {name, catalog_id: catalogId, parent_id: parentId}
        return diezApi.request(
            {iface: apiIfaces.catalogCategory, method: apiMethods.create, data},
            (response) => {
                const id = parseCreatedId(response)
                if (
                    response &&
                    typeof response === 'object' &&
                    Object.keys(response).length === 1
                ) {
                    // При ответе только с ID используем отправленные поля до следующей загрузки.
                    return {
                        id,
                        category: {
                            ...data,
                            id,
                            path: null,
                            ciid: null,
                            order_index: 0,
                            deleted_at: null,
                        },
                    }
                }
                const [category] = parseCategories([response])
                if (
                    !category ||
                    category.id !== id ||
                    category.catalog_id !== catalogId ||
                    category.parent_id !== parentId ||
                    !category.name.trim() ||
                    category.deleted_at
                ) {
                    throw new Error('API не подтвердил создание категории подшипников')
                }
                return {id, category}
            },
        )
    },

    async update(
        original: CatalogItemBase,
        dto: BearingDto,
        sessionId = useSessionStore.getState().sessionId,
    ): Promise<CatalogItemBase> {
        const isCurrent = () => useSessionStore.getState().sessionId === sessionId
        const {id, name, parent_id, details} = original
        const checkVersion = await diezApi.request(
            {iface: apiIfaces.diaes, method: apiMethods.getCapabilities},
            (response) =>
                typeof response === 'object' &&
                response !== null &&
                'catalogItemExpectedVersion' in response &&
                response.catalogItemExpectedVersion === true,
            {isCurrent},
        )
        if (!isCurrent()) throw new RequestContextChangedError()
        return diezApi.request(
            {
                iface: apiIfaces.catalogItem,
                method: apiMethods.update,
                data: {
                    id,
                    ...(checkVersion ? {expected: {name, parent_id, details}} : {}),
                    name: dto.name,
                    parent_id: dto.parent_id,
                    details: dto.details,
                },
            },
            (data) => {
                const [saved] = parseItemBases([data])
                if (!saved || saved.id !== id || saved.catalog_id !== dto.catalog_id)
                    throw new Error('API не подтвердил обновление подшипника')
                return saved
            },
            {isCurrent},
        )
    },

    softDelete: (id: number) => markDeleted(apiIfaces.catalogItem, id),
}
