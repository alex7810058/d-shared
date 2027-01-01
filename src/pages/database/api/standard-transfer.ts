import {z} from 'zod'

import {canonicalBearings, schemeImagesApi} from '@/entities/aggregate'
import type {EtalonCard} from '@/entities/etalon'
import {type MachineValues} from '@/entities/machine-properties'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {sameConfiguration, transferredBlocks} from '../utils/configuration'
import {assignmentCards, createdAssignmentsMatch} from './assignment-cards'

const inherited = z.object({
    templateName: z.string().nullable(),
    monitoring: z.boolean(),
    masterShaftNo: z.int().positive().nullable(),
    reportId: z.int(),
})
const machine = inherited.extend({
    maxInspectIntervalDays: z.int().min(0).max(32767),
    isVertical: z.boolean(),
})
const savedProperties = z.object({
    contractVersion: z.literal(3),
    id: z.int().positive(),
    sourceEtalon: z.object({etalonId: z.int().positive(), revision: z.int().positive()}),
    isVertical: z.boolean(),
    propertiesPersisted: z.literal(true),
    rawMaxInspectIntervalDays: z.int(),
    properties: inherited.extend({sourceTemplateUnitId: z.int().positive().nullable()}),
})

/** Готовит образец для сверки копии. В запрос создания состав и служебные поля не входят. */
export type CreationOverrides = Partial<Omit<MachineValues, 'name' | 'unitid'>>

/** Проверка копии учитывает изменённые в окне создания свойства. */
export function standardTransfer(card: EtalonCard, name: string, changes: CreationOverrides = {}) {
    const {configuration, images, markup, defects, properties} = card.snapshot
    const {isVertical, maxInspectIntervalDays, ...settings} = machine.parse({
        ...properties,
        ...changes,
    })
    const shafts = markup ? [...configuration.shafts, markup] : configuration.shafts
    return {
        name:
            isVertical && !name.includes('(В)')
                ? name + '(В)'
                : changes.isVertical === false
                  ? name.replace('(В)', '')
                  : name,
        configuration: {
            ...configuration,
            blocks: transferredBlocks(configuration.blocks),
            shafts,
            bearings: canonicalBearings(configuration.bearings),
            possible_defects: assignmentCards(defects) ?? [],
        },
        sourceEtalon: {etalonId: card.etalonId, revision: card.revision},
        rawMaxInspectIntervalDays: maxInspectIntervalDays,
        properties: {...settings, sourceTemplateUnitId: card.sourceUnitId},
        images,
    }
}

function configurationValue(field: string, raw: unknown): unknown {
    const value: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (field === 'blocks') return transferredBlocks(value)
    if (field === 'bearings') return canonicalBearings(value)
    if (field !== 'shafts' || !Array.isArray(value)) return value
    return value.flatMap((item: unknown) => {
        if (!item || typeof item !== 'object' || !('id' in item) || item.id !== '__fp__')
            return [item]
        const {
            _dies_aggregate_properties_v1: _properties,
            _dies_source_etalon_v1: _source,
            _dies_root_icons_v1: _icons,
            _dies_copy_route_slots_v1: _slots,
            ...marker
        } = item as Record<string, unknown>
        return Object.keys(marker).length === 1 ? [] : [marker]
    })
}

/** Сверяет рабочую машину с выбранной ревизией эталона после транзакции создания. */
export async function verifyStandardTransfer(
    id: number,
    input: {unitid: string; placement_id: number},
    expected: ReturnType<typeof standardTransfer>,
) {
    const [unit, saved, images] = await Promise.all([
        diezApi.request({iface: apiIfaces.unit, method: apiMethods.getOne, data: {id}}, (value) =>
            z.record(z.string(), z.unknown()).parse(value),
        ),
        diezApi.request(
            {iface: apiIfaces.unit, method: apiMethods.getProperties, data: {id}},
            (value) => savedProperties.parse(value),
        ),
        schemeImagesApi.load(id),
    ])
    if (
        unit.id !== id ||
        unit.deleted_at != null ||
        unit.name !== expected.name ||
        unit.unitid !== input.unitid ||
        unit.placement_id !== input.placement_id ||
        saved.id !== id ||
        saved.isVertical !== expected.name.includes('(В)') ||
        saved.rawMaxInspectIntervalDays !== expected.rawMaxInspectIntervalDays ||
        !sameConfiguration(saved.sourceEtalon, expected.sourceEtalon) ||
        !sameConfiguration(saved.properties, expected.properties) ||
        !sameConfiguration(images, expected.images)
    )
        throw Error('Свойства или рисунки не совпадают')
    for (const [field, value] of Object.entries(expected.configuration)) {
        const matches =
            field === 'possible_defects'
                ? createdAssignmentsMatch(expected.configuration.possible_defects, unit[field])
                : sameConfiguration(configurationValue(field, unit[field]), value)
        if (!matches) throw Error('Состав агрегата отличается от эталона.')
    }
}
