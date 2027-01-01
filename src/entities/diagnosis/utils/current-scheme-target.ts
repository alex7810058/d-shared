import {
    bearingFulcrumId,
    nestedItems,
    schemeElements,
    type AggregateConfiguration,
    type AggregateItem,
} from '@/entities/aggregate'

import type {ConcreteConfiguration} from '../api/diagnosis-targets-repository'
import type {SchemeTarget} from '../model/diagnosis'

type Target = ConcreteConfiguration['targetObjects'][number]
const single = <T>(items: T[]) => (items.length === 1 ? items[0] : undefined)

function linkId(value: unknown): string | undefined {
    if (value && typeof value === 'object')
        return linkId('value' in value ? value.value : 'id' in value ? value.id : undefined)
    return typeof value === 'string' && value ? value : undefined
}

// Сохранённая ссылка редактора и поле расчётной конфигурации должны совпадать.
function link(editor: unknown, canonical: unknown) {
    const ids = [editor, canonical].filter((v) => v != null && v !== '').map(linkId)
    return single([...new Set(ids)])
}

function uniqueItem(items: AggregateItem[], id: string | undefined) {
    return id ? single(items.filter((item) => item.id === id)) : undefined
}

// CFulcrum::findTargetHelper выбирает позицию среди всех деталей до проверки класса.
function slot(items: AggregateItem[], owned: AggregateItem[], index: number) {
    const positions = new Map<number, AggregateItem>()
    for (const item of owned) {
        const n = item.rawTargetNo ?? (owned.length === 1 ? 0 : undefined)
        if (
            typeof n !== 'number' ||
            !Number.isInteger(n) ||
            n < 0 ||
            n >= owned.length ||
            positions.has(n)
        )
            return
        positions.set(n, item)
    }
    return uniqueItem(items, positions.get(index)?.id)
}

function supplementTarget(
    unit: AggregateConfiguration,
    shaft: AggregateItem,
    entry: number,
    index: number,
): SchemeTarget | undefined {
    const items = nestedItems(unit.supplements)
    const owned = items.filter((s) => link(s.shaft, s.shaftId) === shaft.id)
    const item = slot(items, owned, index)
    const expected =
        entry === 9 ? 'wheel' : entry === 10 ? 'anchor' : entry === 11 ? 'hammers' : null
    // У якоря поле kind в редакторе может означать тип двигателя.
    if (item && (!expected || (item.type ?? item.kind) === expected))
        return {kind: 'supplement', id: item.id}
}

function transmissionTarget(
    unit: AggregateConfiguration,
    shaft: AggregateItem,
    entry: number,
    index: number,
): SchemeTarget | undefined {
    const expected = entry === 6 ? 'gear' : entry === 7 ? 'sleeve' : entry === 13 ? 'belt' : null
    const matches = (t: AggregateItem) => !expected || link(t.type, t.kind) === expected
    const incoming = (s: AggregateItem) =>
        uniqueItem(unit.transmissions, link(s.transmission, s.transmissionId))
    if (index === 0) {
        const item = incoming(shaft)
        if (!item || !matches(item)) return
        if ((item.slave || item.slaveShaftId) && link(item.slave, item.slaveShaftId) !== shaft.id)
            return
        return {kind: 'transmission', id: item.id}
    }
    const outgoing = unit.transmissions.filter((t) => link(t.master, t.masterShaftId) === shaft.id)
    const shafts = schemeElements(unit, 'shaft')
    const bySlave = new Map<string, AggregateItem>()
    for (const item of outgoing) {
        const child = uniqueItem(shafts, link(item.slave, item.slaveShaftId))
        if (!child || incoming(child) !== item || bySlave.has(child.id)) return
        bySlave.set(child.id, item)
    }
    // У каждого класса передач своя нумерация с единицы в порядке ведомых валов.
    const order = shaft.slaveShaftIds
    let item: AggregateItem | undefined
    if (Array.isArray(order) && order.length) {
        const ids = order.map(linkId)
        if (ids.length !== bySlave.size || new Set(ids).size !== ids.length) return
        const sorted: AggregateItem[] = []
        for (const id of ids) {
            const candidate = id && bySlave.get(id)
            if (!candidate) return
            if (matches(candidate)) sorted.push(candidate)
        }
        item = sorted[index - 1]
    } else if (index === 1) item = single(outgoing.filter(matches))
    return item ? {kind: 'transmission', id: item.id} : undefined
}

/** Повторяет поиск цели от первой опоры состояния в новой конфигурации с устойчивыми ID. */
export function snapshotSchemeTarget(
    unit: AggregateConfiguration,
    fulcrumId: string | undefined,
    entry: number | undefined,
    index: number,
): SchemeTarget | undefined {
    if (!fulcrumId || entry == null) return
    const point = uniqueItem(schemeElements(unit, 'fulcrum'), fulcrumId)
    if (!point) return
    if (entry < 3) {
        const bearings = nestedItems(unit.bearings)
        const bearing = slot(
            bearings,
            bearings.filter((b) => bearingFulcrumId(b) === fulcrumId),
            index,
        )
        if (
            !bearing ||
            (entry === 1 && bearing.kind !== 'rolling') ||
            (entry === 2 && bearing.kind !== 'slide')
        )
            return
    }
    if (entry <= 3) return {kind: 'fulcrum', id: point.id}
    const shaft = uniqueItem(schemeElements(unit, 'shaft'), link(point.shaft, point.shaftId))
    if (!shaft) return
    if (entry === 4) return {kind: 'shaft', id: shaft.id}
    if ((entry >= 5 && entry <= 7) || entry === 13)
        return transmissionTarget(unit, shaft, entry, index)
    if (entry >= 8 && entry <= 11) return supplementTarget(unit, shaft, entry, index)
    return
}

function shaftFor(target: Target, config: ConcreteConfiguration, unit: AggregateConfiguration) {
    const block = single(config.blocks.filter((b) => b.blockNumber === target.blockNumber))
    if (!block || target.shaftPosition === null) return undefined
    const number = block.firstShaft + target.shaftPosition + 1
    const shafts = schemeElements(unit, 'shaft')
    return uniqueItem(shafts, single(shafts.filter((s) => Number(s.number) === number))?.id)
}

/** Сопоставляет найденный расчётный объект с текущей деталью; дубли и отсутствующие связи отвергает. */
export function currentSchemeTarget(
    target: Target,
    config: ConcreteConfiguration,
    unit: AggregateConfiguration,
): SchemeTarget | undefined {
    const entry = target.targetEntryNo
    if (entry <= 3) {
        const points = schemeElements(unit, 'fulcrum')
        const f = uniqueItem(
            points,
            single(points.filter((p) => Number(p.number) === target.pointNo))?.id,
        )
        return f ? {kind: 'fulcrum', id: f.id} : undefined
    }
    if (entry === 4) {
        const shaft = shaftFor(target, config, unit)
        return shaft ? {kind: 'shaft', id: shaft.id} : undefined
    }
    if ((entry >= 5 && entry <= 7) || entry === 13) {
        // Входящая передача однозначно принадлежит ведомому валу; не угадываем порядок исходящих.
        const incoming = config.targetObjects.filter(
            (t) =>
                t.objectOffset === target.objectOffset && t.targetEntryNo === 5 && t.targetNo === 0,
        )
        const shafts = incoming.map((t) => shaftFor(t, config, unit))
        const ids = [...new Set(shafts.map((s) => s?.id))]
        if (!shafts.length || ids.length !== 1 || !ids[0]) return undefined
        return transmissionTarget(unit, shafts[0]!, entry, 0)
    }
    if (entry >= 8 && entry <= 11) {
        const shaft = shaftFor(target, config, unit)
        if (!shaft) return undefined
        return supplementTarget(unit, shaft, entry, target.targetNo)
    }
    return undefined
}
