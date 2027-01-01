import type {QueryClient} from '@tanstack/react-query'

import {parseEquipmentList} from '@/features/equipment-tree'
import {getUnitList, queryKeys, RequestContextChangedError} from '@/shared/api'

import type {ImportRoute, ImportRouteType, RouteTaskForm} from '../model/types'
import {encodeRouteTaskMrs, type RouteTaskMrs} from '../utils/route-task-mrs'
import {dataImportRepository} from './data-import-repository'

const legacyTypes = ['Основной', 'Специальный', 'СКЗ'] as const
type Unit = ReturnType<typeof parseEquipmentList>[number]

function typeOf(route: Pick<ImportRoute, 'routeTypeId'>, types: ImportRouteType[]) {
    const name = types.find(({id}) => id === route.routeTypeId)?.name
    return legacyTypes.findIndex((type) => type.toLowerCase() === name?.toLowerCase())
}

function routesOfLegacyType(routes: ImportRoute[], type: number, types: ImportRouteType[]) {
    return routes.filter((route) => typeOf(route, types) === type)
}

function uidOf(unit: Unit) {
    return Number(unit.sourceId)
}

function legacyRow(unit: Unit | undefined, type: number) {
    if (
        !unit?.unitId ||
        unit.unitId.includes(' -') ||
        unit.unitId.includes('<') ||
        unit.unitId.startsWith('т:') ||
        unit.name.includes('<') ||
        !legacyTypes[type]
    )
        return undefined
    const name = unit.name.startsWith(unit.unitId + ' -')
        ? unit.name
        : unit.unitId + ' - ' + unit.name
    return name + '<' + type + ' тип ' + legacyTypes[type] + '>'
}

function legacyContourRow(unit: Unit | undefined, mode: 31 | 32, pointNo: number) {
    const base = legacyRow(unit, 0)
    if (!base) return undefined
    const marker = mode === 31 ? `оп${pointNo}:13` : 'осн:24'
    return base.slice(0, base.lastIndexOf('<')) + `<3 тип КД-${marker}>#${pointNo}`
}

const freshQuery = {staleTime: 0, retry: false} as const

async function readUnits(client: QueryClient) {
    const data = await client.fetchQuery({
        queryKey: queryKeys.equipment.units,
        queryFn: getUnitList,
        ...freshQuery,
    })
    return parseEquipmentList(data, 'unit')
}

function readTypes(client: QueryClient) {
    return client.fetchQuery({
        queryKey: queryKeys.dataImport.routeTypes,
        queryFn: dataImportRepository.getRouteTypes,
        ...freshQuery,
    })
}

function readRoutes(client: QueryClient, uid: number, targetDeviceTypeCode: number | undefined) {
    return client.fetchQuery({
        queryKey: queryKeys.dataImport.routes(uid, targetDeviceTypeCode),
        queryFn: () => dataImportRepository.getRoutes(uid, targetDeviceTypeCode),
        ...freshQuery,
    })
}

async function collectLegacyRows(
    task: RouteTaskForm,
    units: Unit[],
    types: ImportRouteType[],
    client: QueryClient,
    isCurrent: () => boolean,
    targetDeviceTypeCode: number | undefined,
) {
    const rows: string[] = []
    const lists = new Map<number, ImportRoute[]>()
    for (const entry of task.entries) {
        if (!isCurrent()) return
        const unit = units.find((item) => uidOf(item) === entry.uid)
        if (entry.kind === 'contour') {
            const row = legacyContourRow(unit, entry.mode, entry.pointNo)
            if (
                !row ||
                units.filter(({unitId}) => !!unitId && unitId === unit?.unitId).length !== 1
            )
                return
            rows.push(row)
            continue
        }
        const type = typeOf(entry, types)
        const row = legacyRow(unit, type)
        if (!row || units.filter(({unitId}) => !!unitId && unitId === unit?.unitId).length !== 1)
            return
        const routes =
            lists.get(entry.uid) ?? (await readRoutes(client, entry.uid, targetDeviceTypeCode))
        lists.set(entry.uid, routes)
        const matches = routesOfLegacyType(routes, type, types)
        if (matches.length !== 1 || matches[0]?.id !== entry.measureRouteId) return
        rows.push(row)
    }
    return rows
}

/** Сохраняет точные ссылки, добавляя строки Legacy для однозначных вариантов из каталога. */
export async function createRouteTaskMrs(
    task: RouteTaskForm,
    client: QueryClient,
    isCurrent: () => boolean,
    targetDeviceTypeCode: number | undefined,
) {
    const [unitResult, typeResult] = await Promise.allSettled([
        readUnits(client),
        task.entries.some((entry) => entry.kind !== 'contour') ? readTypes(client) : [],
    ])
    const units = unitResult.status === 'fulfilled' ? unitResult.value : []
    // При недоступном каталоге файл сохраняет точный состав ДИЭС.
    const rows =
        unitResult.status === 'fulfilled' && typeResult.status === 'fulfilled'
            ? await collectLegacyRows(
                  task,
                  units,
                  typeResult.value,
                  client,
                  isCurrent,
                  targetDeviceTypeCode,
              ).catch(() => undefined)
            : undefined
    return encodeRouteTaskMrs(
        {
            name: task.name,
            routes: task.entries.map((entry) => {
                const unitCode = units.find((unit) => uidOf(unit) === entry.uid)?.unitId
                const identity =
                    entry.kind === 'contour'
                        ? {
                              uid: entry.uid,
                              kind: 'contour' as const,
                              mode: entry.mode,
                              pointNo: entry.pointNo,
                          }
                        : {uid: entry.uid, measureRouteId: entry.measureRouteId}
                return {...identity, ...(unitCode ? {unitCode} : {})}
            }),
        },
        rows,
    )
}

/** Разрешает весь состав по действующим агрегатам и маршрутам до изменения формы. */
export async function resolveRouteTaskMrs(
    file: RouteTaskMrs,
    client: QueryClient,
    isCurrent: () => boolean,
    targetDeviceTypeCode: number | undefined,
): Promise<RouteTaskForm> {
    const legacyRoutes = file.format === 'diezre' ? file.legacyRoutes : undefined
    const needsTypes =
        file.routes.some((reference) => 'type' in reference && reference.type !== 3) ||
        legacyRoutes?.some((reference) => reference.type !== 3)
    const [units, types] = await Promise.all([
        readUnits(client),
        needsTypes ? readTypes(client) : [],
    ])
    const references = file.routes.map((reference) => {
        const candidates =
            'uid' in reference
                ? units.filter(
                      (unit) =>
                          uidOf(unit) === reference.uid &&
                          (reference.unitCode === undefined || unit.unitId === reference.unitCode),
                  )
                : units.filter((unit) => unit.unitId === reference.unitCode)
        const label = reference.unitCode ?? ('uid' in reference ? '№' + reference.uid : '')
        if (candidates.length !== 1)
            throw new Error('В текущей базе не найден однозначный агрегат «' + label + '»')
        return {reference, unit: candidates[0]!}
    })

    const byUid = new Map<number, ImportRoute[]>()
    for (const {unit, reference} of references) {
        if (!isCurrent()) throw new RequestContextChangedError()
        if (
            ('kind' in reference && reference.kind === 'contour') ||
            ('type' in reference && reference.type === 3)
        )
            continue
        const uid = uidOf(unit)
        if (!byUid.has(uid)) byUid.set(uid, await readRoutes(client, uid, targetDeviceTypeCode))
    }

    const seen = new Set<string>()
    const entries = references.map(({reference, unit}, index) => {
        const uid = uidOf(unit)
        if (
            ('kind' in reference && reference.kind === 'contour') ||
            ('type' in reference && reference.type === 3)
        ) {
            if (targetDeviceTypeCode !== 16) throw new Error('Контур доступен только для Falcon')
            const legacy = legacyRoutes?.[index]
            if (
                legacy &&
                (legacy.type !== 3 ||
                    legacy.unitCode !== unit.unitId ||
                    legacy.mode !== reference.mode ||
                    legacy.pointNo !== reference.pointNo)
            )
                throw new Error('Части состава .mrs противоречат друг другу')
            const key = `${uid}:contour:${reference.mode}:${reference.pointNo}`
            if (seen.has(key)) throw new Error(unit.name + ': контур повторяется в файле')
            seen.add(key)
            return {
                kind: 'contour' as const,
                uid,
                unitName: unit.name,
                routeName:
                    reference.mode === 31 ? `КД опоры №${reference.pointNo}` : 'КД основания',
                functionCount: reference.mode === 31 ? 13 : 24,
                mode: reference.mode,
                pointNo: reference.pointNo,
            }
        }
        if (!('measureRouteId' in reference) && !('type' in reference))
            throw new Error('Некорректная строка состава')
        const routes = byUid.get(uid) ?? []
        const matches =
            'measureRouteId' in reference
                ? routes.filter(({id}) => id === reference.measureRouteId)
                : routesOfLegacyType(routes, reference.type, types)
        const label =
            'measureRouteId' in reference
                ? '№' + reference.measureRouteId
                : '«' + legacyTypes[reference.type] + '»'
        if (matches.length !== 1)
            throw new Error(
                unit.name +
                    ': маршрут ' +
                    label +
                    (matches.length ? ' представлен несколькими вариантами' : ' не найден'),
            )
        const route = matches[0]!
        const legacy = legacyRoutes?.[index]
        if (
            legacy &&
            (legacy.type === 3 ||
                legacy.unitCode !== unit.unitId ||
                legacy.type !== typeOf(route, types))
        )
            throw new Error('Части состава .mrs противоречат друг другу')
        const key = uid + ':' + route.id
        if (seen.has(key))
            throw new Error(unit.name + ': маршрут ' + label + ' повторяется в файле')
        seen.add(key)
        return {
            uid,
            measureRouteId: route.id,
            unitName: unit.name,
            routeName: route.name,
            routeTypeId: route.routeTypeId,
            functionCount: route.functionCount,
            deviceLabels: route.deviceLabels,
        }
    })
    return {name: file.name, entries}
}
