import type {Catalog, CatalogItem} from '@/entities/catalog'
import {
    bearingRollingGeometryFields,
    bearingSlideGeometryFields,
    readBearingNumber,
} from '@/features/bearing-editor'

import {bearingFulcrumId} from './nested-elements'
import {textValue, type DraftItem} from './utils'

type BearingCatalog = {catalogs: Catalog[]; items: CatalogItem[]}

/** Находит одну модель по коду или ID. Если указаны оба, они должны совпадать. */
export function bearingModel(item: Record<string, unknown>, catalog: BearingCatalog) {
    const {cid, ciid, catalogItemId} = item
    const byId = catalogItemId != null && catalogItemId !== ''
    const id =
        typeof catalogItemId === 'string' && /^\d+$/.test(catalogItemId)
            ? Number(catalogItemId)
            : catalogItemId
    if (byId && (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1)) return
    if (ciid != null && typeof ciid !== 'string') return
    if (cid != null && typeof cid !== 'string') return
    const code = ciid?.trim()
    if (!byId && !code) return
    const matches = catalog.items.filter((row) => {
        if (row.deleted_at || (code ? row.ciid !== code : row.id !== id)) return false
        return (
            !cid ||
            cid === '_ALL' ||
            catalog.catalogs.some((c) => c.id === row.catalog_id && c.cid === cid)
        )
    })
    if (matches.length === 1 && (!byId || matches[0]?.id === id)) return matches[0]
}

/** Не добавляет неоднозначный код к однозначному идентификатору выбранной модели. */
export function bearingModelKeys(row: CatalogItem, catalog: BearingCatalog) {
    const cid = catalog.catalogs.find((c) => c.id === row.catalog_id)?.cid ?? undefined
    const ciid = row.ciid || undefined
    const codes = {cid, ciid}
    return {
        catalogItemId: row.id,
        ...(ciid && bearingModel(codes, catalog)?.id === row.id ? codes : {}),
    }
}

function fields(kind: unknown) {
    return kind === 'slide' ? bearingSlideGeometryFields : bearingRollingGeometryFields
}

/** Отделяет модели подшипников от записей, которые обозначают вид или папку. */
export function bearingDetails(row: CatalogItem) {
    const data = row.details
    return data &&
        typeof data === 'object' &&
        !Array.isArray(data) &&
        (data.kind === 'rolling' || data.kind === 'slide')
        ? data
        : null
}

/** Выбор меняет модель, сохраняя идентификатор назначенного подшипника и его опору. */
export function selectBearingModel(
    item: DraftItem,
    row: CatalogItem,
    catalog: BearingCatalog,
): DraftItem | undefined {
    const data = bearingDetails(row)
    if (!data || row.deleted_at) return
    const model: DraftItem = {
        id: item.id,
        fulcrum: bearingFulcrumId(item),
        ...bearingModelKeys(row, catalog),
        name: row.name,
        bearingSearchName: row.name,
        kind: data.kind,
    }
    for (const [key] of fields(data.kind)) {
        const value = readBearingNumber(data[key])
        if (value !== undefined) model[key] = value
    }
    if (data.type_id != null) model.type_id = data.type_id
    return model
}

/** Отображает радиальный зазор в мкм. Ноль в справочнике означает неизвестный зазор. */
export function bearingLabel(
    name: string,
    data: Record<string, unknown>,
    id: unknown,
    duplicate = false,
) {
    const gap = data.kind === 'slide' ? readBearingNumber(data.radial_clearance_mm) : undefined
    const showGap = gap !== undefined && !name.toLocaleLowerCase('ru').includes('радиальный зазор')
    const label = showGap
        ? name + ' (радиальный зазор ' + (gap === 0 ? 'неизвестен' : gap + ' мкм') + ')'
        : name
    return id && (duplicate || gap !== undefined) ? label + ' · №' + textValue(id) : label
}

/** Различает одноимённые модели в обычном поиске и среди аналогов без изменения карточек. */
export function bearingOptions(items: CatalogItem[]) {
    const duplicates = duplicateBearingNames(items)
    return items.flatMap((row) => {
        const data = bearingDetails(row)
        if (!data || row.deleted_at || !row.name) return []
        const name = bearingLabel(row.name, data, row.id, duplicates.has(row.name))
        return [name === row.name ? row : {...row, name}]
    })
}

/** Находит маркировки, для которых в списке нужен номер карточки. */
export function duplicateBearingNames(items: Record<string, unknown>[]) {
    const names = new Set<string>()
    const duplicates = new Set<string>()
    for (const {name} of items) {
        if (typeof name !== 'string') continue
        if (names.has(name)) duplicates.add(name)
        names.add(name)
    }
    return duplicates
}

/** Сверяет данные выбора с перечитанной карточкой, не заменяя поля в черновике. */
export function bearingChangeNotice(item: DraftItem, selected?: CatalogItem) {
    if (!item.catalogItemId) return
    const details = selected && bearingDetails(selected)
    if (!selected || !details)
        return 'Карточка подшипника недоступна. Выбранные параметры сохранены в черновике.'
    if (
        (item.kind && item.kind !== details.kind) ||
        (item.name && item.name !== selected.name) ||
        textValue(item.type_id) !== textValue(details.type_id) ||
        fields(details.kind).some(
            ([key]) => readBearingNumber(item[key]) !== readBearingNumber(details[key]),
        )
    )
        return 'Карточка подшипника изменилась. Выбранные параметры сохранены в черновике.'
}
