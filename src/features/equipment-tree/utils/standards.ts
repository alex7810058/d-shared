import {etalonNodeId, type EtalonSummary} from '@/entities/etalon'

import type {EquipmentRecord} from '../model/equipment'

function object(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Некорректная запись каталога эталонов')
    return value as Record<string, unknown>
}
function id(value: unknown): string {
    if (
        (typeof value === 'number' && Number.isFinite(value)) ||
        (typeof value === 'string' && value.trim())
    )
        return String(value)
    throw new Error('Некорректный идентификатор каталога эталонов')
}
function name(value: unknown): string {
    if (typeof value !== 'string') throw new Error('Некорректное название эталона')
    return value
}
function order(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null
}
/** Проверяет поддерживаемую форму списка каталога без предположений о неиспользуемых полях. */
export function parseCatalogRows(data: unknown): Record<string, unknown>[] {
    const rows = Array.isArray(data) ? data : (object(data).rows ?? object(data).data)
    if (!Array.isArray(rows)) throw new Error('Некорректный список каталога эталонов')
    return rows.map(object)
}
/** Находит каталог, которому принадлежат папки эталонов. */
export function findStandardsCatalog(data: unknown): string | null {
    const catalog = parseCatalogRows(data).find(
        (row) => row.type === 'unit_template' && !row.deleted_at,
    )
    return catalog ? id(catalog.id) : null
}
/** Связывает записи R13 с папками, исключая удалённые поддеревья. */
export function parseStandards(
    catalogId: string | null,
    categoryData: unknown,
    items: EtalonSummary[],
): EquipmentRecord[] {
    const allCategories = parseCatalogRows(categoryData).filter(
        (row) => String(row.catalog_id) === catalogId,
    )
    const byId = new Map(allCategories.map((row) => [String(row.id), row]))
    function hidden(id: unknown): boolean {
        const seen = new Set<string>()
        let current = typeof id === 'string' || typeof id === 'number' ? String(id) : ''
        while (current && !seen.has(current)) {
            seen.add(current)
            const row = byId.get(current)
            if (!row) return false
            if (row.deleted_at) return true
            const parent = row.parent_id
            current = typeof parent === 'string' || typeof parent === 'number' ? String(parent) : ''
            if (current === '1') current = ''
        }
        return false
    }
    const categories = allCategories.filter((row) => !hidden(row.id))
    const records: EquipmentRecord[] = categories.map((row) => ({
        id: 'placement:standard:' + id(row.id),
        sourceId: id(row.id),
        kind: 'placement',
        name: name(row.name),
        order: order(row.order_index),
        parentId:
            row.parent_id == null ||
            row.parent_id === 0 ||
            row.parent_id === '0' ||
            row.parent_id === 1 ||
            row.parent_id === '1'
                ? null
                : 'placement:standard:' + id(row.parent_id),
    }))
    for (const item of items) {
        if (item.archived || hidden(item.parentCategoryId)) continue
        records.push({
            id: etalonNodeId(item.etalonId),
            sourceId: String(item.etalonId),
            kind: 'unit',
            name: item.etalonId + ' - ' + item.name,
            machineName: item.machineName,
            machineUnitId: item.machineUnitId,
            revision: item.revision,
            order: item.orderIndex ?? null,
            parentId:
                item.parentCategoryId === null || !byId.has(String(item.parentCategoryId))
                    ? null
                    : 'placement:standard:' + item.parentCategoryId,
        })
    }
    if (new Set(records.map((record) => record.id)).size !== records.length)
        throw new Error('Повторяющийся идентификатор эталона')
    return records
}
