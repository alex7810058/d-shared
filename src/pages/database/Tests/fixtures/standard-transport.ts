import {vi} from 'vitest'

import {unitFixture} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

export const selected = {etalonId: 5, revision: 7}
export const summary = {...selected, name: 'Образец', parentCategoryId: null, archived: false}
export const standardFixture = {
    version: 1,
    properties: {
        templateName: 'Связь',
        name: 'Типовой двигатель',
        unitid: 'std1',
        maxInspectIntervalDays: 101,
        masterShaftNo: 1,
        monitoring: true,
        reportId: 5,
        isVertical: false,
        sourceTemplateUnitId: null,
    },
    configuration: {
        blocks: [
            {id: 'b1', name: 'Двигатель', first_shaft: '1', first_fulcrum: '1', placement: {}},
        ],
        shafts: [{id: 's1', block: 'b1', number: '1'}],
        fulcrums: [
            {
                id: 'f1',
                name: 'Опора 1',
                shaft: 's1',
                block: 'b1',
                number: '1',
                axialSensitivity: '',
                verticalSensitivity: '',
                horizontalSensitivity: '',
            },
            {
                id: 'f2',
                name: 'Опора 2',
                shaft: 's1',
                block: 'b1',
                number: '2',
                axialSensitivity: '',
                verticalSensitivity: '',
                horizontalSensitivity: '',
            },
        ],
        bearings: [],
        transmissions: [],
        supplements: [],
    },
    defects: [
        {
            id: 'd1',
            name: 'Тестовый дефект на опоре 1',
            diag_state_id: 10,
            fulcrumIds: ['f1'],
            is_active: true,
        },
    ],
    markup: null,
    images: {
        functional: 'data:image/png;base64,aGVsbG8=',
        cinematic: 'data:image/png;base64,d29ybGQ=',
    },
}

/** Имитирует ответ R13 на создание одной рабочей машины с обеими схемами. */
export function standardTransport(overrides: Record<string, unknown> = {}) {
    const snapshot = {...structuredClone(standardFixture), ...overrides}
    const {name: _name, unitid: _id, isVertical, ...properties} = snapshot.properties
    const state = {
        unit: undefined as Record<string, unknown> | undefined,
        pictures: [] as Record<string, unknown>[],
        properties,
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.catalog)
            return parse([
                {
                    id: 2,
                    type: 'diag_state',
                    cid: 'DS',
                    name: 'Дефекты',
                    description: null,
                    is_editable_by_user: false,
                },
            ])
        if (args.iface === apiIfaces.catalogCategory) return parse([])
        if (args.iface === apiIfaces.catalogItem && args.method === apiMethods.getList)
            return parse([
                {
                    id: 10,
                    catalog_id: 2,
                    details: null,
                    name: 'Тестовый дефект',
                    catalog_category_id: null,
                    parent_id: null,
                    path: null,
                    ciid: null,
                    order_index: 0,
                    deleted_at: null,
                },
            ])
        if (args.iface === apiIfaces.unitPicture && args.method === apiMethods.getList)
            return parse(structuredClone(state.pictures))
        if (args.iface !== apiIfaces.unit) throw Error('Неожиданный интерфейс')
        const result = {contractVersion: 1, databaseWritePerformed: false}
        if (args.method === apiMethods.listEtalons) return parse({...result, items: [summary]})
        if (args.method === apiMethods.getEtalon)
            return parse({...result, ...summary, snapshot: structuredClone(snapshot)})
        if (args.method === apiMethods.createUnitFromEtalon) {
            const data = {
                name: _name,
                unitid: _id,
                ...(args.data as {name?: string; unitid?: string; placementId: number}),
            }
            const edits = (args.data as {properties?: {isVertical?: boolean; reportId?: number}})
                .properties
            const vertical = edits?.isVertical ?? isVertical
            if (edits?.reportId !== undefined) properties.reportId = edits.reportId
            const name =
                vertical && !data.name.includes('(В)')
                    ? data.name + '(В)'
                    : vertical
                      ? data.name
                      : data.name.replace('(В)', '')
            const marker = {
                id: '__fp__',
                ...(snapshot.markup as object | null),
                _dies_source_etalon_v1: selected,
                _dies_copy_route_slots_v1: [{id: 44, type: 17}, null, null],
                _dies_aggregate_properties_v1: {version: 1, ...properties},
            }
            state.unit = {
                ...unitFixture,
                id: 42,
                ...structuredClone(snapshot.configuration),
                shafts: [...snapshot.configuration.shafts, marker],
                possible_defects: structuredClone(snapshot.defects),
                name,
                unitid: data.unitid,
                placement_id: data.placementId,
            }
            state.pictures = Object.entries(snapshot.images)
                .filter(([, contents]) => contents)
                .map(([kind, contents]) => ({uid: 42, kind, contents}))
            return parse({
                ...data,
                name,
                contractVersion: 1,
                databaseWritePerformed: true,
                createdUnitId: 42,
            })
        }
        if (args.method === apiMethods.getOne) return parse(structuredClone(state.unit))
        if (args.method === apiMethods.getList)
            return parse(state.unit ? [structuredClone(state.unit)] : [])
        if (args.method === apiMethods.getProperties)
            return parse({
                contractVersion: 3,
                id: 42,
                unitid: state.unit!.unitid,
                name: state.unit!.name,
                isVertical: String(state.unit!.name).includes('(В)'),
                propertiesPersisted: true,
                sourceEtalon: selected,
                rawMaxInspectIntervalDays: properties.maxInspectIntervalDays,
                properties: {
                    ...properties,
                    maxInspectIntervalDays: properties.maxInspectIntervalDays || 100,
                },
                availableMasterShafts: [{id: 's1', number: 1, blockId: 'b1'}],
                warnings: [],
            })
        throw Error(`Неожиданный запрос ${args.iface}.${args.method}`)
    })
    return {state, request}
}
