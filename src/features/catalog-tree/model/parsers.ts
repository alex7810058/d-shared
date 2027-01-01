// src/features/catalog-tree/model/parsers.ts

import type {Catalog, CatalogCategory, CatalogItem, CatalogItemBase} from '@/entities/catalog'
import {
    booleanLike,
    nullValue,
    nullableString,
    numberOrNull,
    numberValue,
    objectOf,
    parseList,
    stringValue,
    union,
} from '@/shared/api'

const catalogParser = objectOf<Catalog>({
    id: numberValue,
    type: stringValue as (value: unknown, path: string) => Catalog['type'],
    cid: union(nullValue, stringValue),
    name: union(nullValue, stringValue),
    description: union(nullValue, stringValue),
    is_editable_by_user: booleanLike,
})

const categoryParser = objectOf<CatalogCategory>({
    id: numberValue,
    catalog_id: numberValue,
    parent_id: numberOrNull,
    name: stringValue,
    path: nullableString,
    ciid: nullableString,
    order_index: numberValue,
    deleted_at: nullableString,
})

const itemParser = objectOf<CatalogItem>({
    id: numberValue,
    catalog_id: numberValue,
    catalog_category_id: numberOrNull,
    parent_id: numberOrNull,
    name: stringValue,
    path: nullableString,
    ciid: nullableString,
    details: parseDetails,
    order_index: numberValue,
    deleted_at: nullableString,
})

const itemBaseParser = objectOf<CatalogItemBase>({
    id: numberValue,
    ciid: nullableString,
    catalog_id: numberValue,
    parent_id: numberOrNull,
    name: stringValue,
    path: nullableString,
    details: parseDetails,
    order_index: numberValue,
    deleted_at: nullableString,
})

function parseDetails(value: unknown, path: string): CatalogItem['details'] {
    if (value === null || value === undefined) return null
    if (typeof value === 'string') {
        if (value.trim() === '') return null
        try {
            return JSON.parse(value)
        } catch {
            throw new Error('Некорректный ответ API: ' + path)
        }
    }
    return value as CatalogItem['details']
}

export function parseCatalogs(data: unknown): Catalog[] {
    return parseList(data, catalogParser, 'catalog')
}

/** Проверяет строки категорий справочников из ответа API. */
export function parseCategories(data: unknown): CatalogCategory[] {
    return parseList(data, categoryParser, 'catalog_category')
}

export function parseItems(data: unknown): CatalogItem[] {
    return parseList(data, itemParser, 'catalog_item')
}

export function parseItemBases(data: unknown): CatalogItemBase[] {
    return parseList(data, itemBaseParser, 'catalog_item_base')
}
