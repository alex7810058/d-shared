import {isEtalonNodeId} from '@/entities/etalon'
import {displayMachineId} from '@/entities/machine-properties'

import type {EquipmentNode, EquipmentRecord, EquipmentStatus} from '../model/equipment'

/** Переносит между разделами только URL-состояние общего дерева, исключая параметры страниц. */
export function getEquipmentTreeSearch(search: string): string {
    const current = new URLSearchParams(search)
    const next = new URLSearchParams()
    for (const key of ['tree', 'q', 'node', 'referenceQ', 'referenceNode']) {
        const value = current.get(key)
        if (value && (key !== 'tree' || value === 'standards')) next.set(key, value)
    }
    const query = next.toString()
    return query ? '?' + query : ''
}

function parseStatus(value: unknown): EquipmentStatus {
    return value === 'emergency' || value === 'warning' || value === 'unknown'
        ? value
        : 'satisfactory'
}

function object(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object'
}
function identifier(value: unknown): string | null {
    return (typeof value === 'string' && value.trim() !== '') ||
        (typeof value === 'number' && Number.isFinite(value))
        ? String(value)
        : null
}
// Сервер помечает удалённой только саму группу. Подгруппы должны исчезнуть
// вместе с ней, сохранив своё место и записи оборудования в базе.
function hiddenPlacements(rows: unknown[]) {
    const children = new Map<string, string[]>()
    const hidden = new Set<string>()
    for (const row of rows) {
        if (!object(row)) continue
        const id = identifier(row.id)
        if (!id) continue
        if (row.deleted_at) hidden.add(id)
        const parent = identifier(row.parent_id)
        if (!parent || parent === '0') continue
        const branch = children.get(parent)
        if (branch) branch.push(id)
        else children.set(parent, [id])
    }
    for (const parent of hidden) {
        for (const child of children.get(parent) ?? []) hidden.add(child)
    }
    return hidden
}

/** Проверяет список API, приводит идентификаторы к строкам и исключает удалённые записи. */
export function parseEquipmentList(
    data: unknown,
    kind: EquipmentRecord['kind'],
): EquipmentRecord[] {
    const rows: unknown = Array.isArray(data)
        ? data
        : object(data)
          ? (data.rows ?? data.data)
          : undefined
    if (!Array.isArray(rows)) throw new Error('API вернул некорректный список оборудования')
    const seen = new Set<string>()
    const hidden = kind === 'placement' ? hiddenPlacements(rows) : undefined
    return rows
        .filter((row) => !object(row) || (!row.deleted_at && !hidden?.has(String(row.id))))
        .map((row: unknown) => {
            if (!object(row)) throw new Error('Некорректная запись оборудования')
            const sourceId = identifier(row.id)
            if (!sourceId || typeof row.name !== 'string' || seen.has(sourceId))
                throw new Error('Некорректная запись оборудования')
            seen.add(sourceId)
            const parent = identifier(kind === 'unit' ? row.placement_id : row.parent_id)
            const label =
                kind === 'unit' ? displayMachineId(identifier(row.unitid) ?? sourceId) : null
            const rawUnitId = row.unitid
            const unitId =
                kind === 'unit' &&
                typeof rawUnitId === 'string' &&
                rawUnitId.trim() &&
                !/^\?+$/.test(rawUnitId.trim())
                    ? rawUnitId
                    : undefined
            return {
                id: kind + ':' + sourceId,
                sourceId,
                kind,
                ...(unitId === undefined ? {} : {unitId}),
                ...(kind === 'unit' ? {statusType: parseStatus(row.statusType)} : {}),
                name: label ? label + ' - ' + row.name : row.name,
                parentId: parent && parent !== '0' ? 'placement:' + parent : null,
                order:
                    row.order_index === null ||
                    (typeof row.order_index === 'number' && Number.isFinite(row.order_index))
                        ? row.order_index
                        : 0,
            }
        })
}
/** Исключает агрегаты без размещения. Эталоны могут находиться в корне. */
export function getPlacedEquipment(records: EquipmentRecord[]): EquipmentRecord[] {
    const placements = new Set(
        records.filter((record) => record.kind === 'placement').map((record) => record.id),
    )
    return records.filter(
        (record) =>
            record.kind === 'placement' ||
            (record.parentId === null && isEtalonNodeId(record.id)) ||
            (record.parentId !== null && placements.has(record.parentId)),
    )
}

/** Для папок при равных индексах решает строковый ID. У эталонов сохраняется порядок списка R13. */
export function compareEquipmentOrder(a: EquipmentRecord, b: EquipmentRecord) {
    if (a.kind !== b.kind) return a.kind === 'unit' ? -1 : 1
    const fallback = isEtalonNodeId(a.id) ? Number.MAX_SAFE_INTEGER : 0
    return (
        (a.order ?? fallback) - (b.order ?? fallback) ||
        (a.kind === 'placement' ? a.sourceId.localeCompare(b.sourceId) : 0)
    )
}

/** Собирает дерево с агрегатами перед местами и защитой от циклических связей. */
export function buildEquipmentTree(records: EquipmentRecord[], search = '') {
    records = getPlacedEquipment(records)
    const byId = new Map(records.map((record) => [record.id, record]))
    const nodes = new Map<string, EquipmentNode>(
        records.map((record) => [record.id, {...record, children: []}]),
    )
    const roots: EquipmentNode[] = []
    let partial = false
    for (const record of records) {
        const seen = new Set([record.id])
        let parent = record.parentId
        let valid = true
        while (parent) {
            if (seen.has(parent) || !byId.has(parent)) {
                valid = false
                break
            }
            seen.add(parent)
            parent = byId.get(parent)?.parentId ?? null
        }
        const node = nodes.get(record.id)!
        if (!valid) partial = true
        if (valid && record.parentId) nodes.get(record.parentId)!.children.push(node)
        else if (record.kind === 'placement' || isEtalonNodeId(record.id)) roots.push(node)
    }
    const query = search.trim().toLocaleLowerCase('ru')
    function filter(items: EquipmentNode[]): EquipmentNode[] {
        return items.sort(compareEquipmentOrder).flatMap((node) => {
            const matches = node.name.toLocaleLowerCase('ru').includes(query)
            const children = filter(node.children)
            return matches
                ? [{...node, children: query ? node.children : children}]
                : children.length
                  ? [{...node, children}]
                  : []
        })
    }
    return {nodes: filter(roots), partial}
}
/** Возвращает цепочку родителей выбранного узла без повторов. */
export function getEquipmentAncestors(records: EquipmentRecord[], id: string | null): Set<string> {
    const byId = new Map(records.map((record) => [record.id, record]))
    const result = new Set<string>()
    let parent = id ? byId.get(id)?.parentId : null
    while (parent && !result.has(parent)) {
        result.add(parent)
        parent = byId.get(parent)?.parentId
    }
    return result
}
