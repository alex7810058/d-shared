import {z} from 'zod'

import {jsonObjectSchema, parseSchema} from '@/shared/lib/validation'

import type {UnitDto, UnitPlacementDto} from '../model/equipment-dto'
import {
    unitBlockDtoSchema,
    unitShaftDtoSchema,
    unitFulcrumDtoSchema,
    unitBearingDtoSchema,
    unitTransmissionDtoSchema,
    unitSupplementDtoSchema,
    unitPossibleDefectDtoSchema,
} from './unit-component-parsers'

const unitDtoSchema: z.ZodType<UnitDto> = z.looseObject({
    id: z.number(),
    placement_id: z.union([z.number(), z.null()]),
    created_at: z.string(),
    last_updated_at: z.string(),
    deleted_at: z.union([z.null(), z.string()]),
    total_op_time: jsonObjectSchema,
    unitid: z.string(),
    name: z.string(),
    description: z.union([z.null(), z.string()]),
    template: z.union([z.null(), z.string()]),
    tcatalog: z.union([z.null(), z.string()]),
    allow_multiple_input_shafts: z.boolean(),
    blocks: z.array(unitBlockDtoSchema),
    shafts: z.array(unitShaftDtoSchema),
    fulcrums: z.array(unitFulcrumDtoSchema),
    bearings: z.array(unitBearingDtoSchema),
    transmissions: z.array(unitTransmissionDtoSchema),
    supplements: z.array(unitSupplementDtoSchema),
    possible_defects: z.array(unitPossibleDefectDtoSchema),
    order_index: z.number().nullable(),
    statusType: z.string().optional(),
})

const unitPlacementDtoSchema: z.ZodType<UnitPlacementDto> = z.looseObject({
    id: z.number(),
    parent_id: z.union([z.number(), z.null()]),
    level: z.number(),
    created_at: z.string(),
    last_updated_at: z.string(),
    deleted_at: z.union([z.null(), z.string()]),
    name: z.string(),
    description: z.union([z.null(), z.string()]),
    order_index: z.number().nullable(),
})

/** Проверяет полный список агрегатов и их вложенную конфигурацию. */
export function parseUnitList(data: unknown): UnitDto[] {
    const rows = parseSchema(
        z.array(z.unknown()),
        unwrapList(data),
        'Некорректный ответ API',
        'unit',
    )
    const active = rows.filter(
        (row) =>
            !(
                row &&
                typeof row === 'object' &&
                'deleted_at' in row &&
                typeof row.deleted_at === 'string' &&
                row.deleted_at.length > 0
            ),
    )
    return parseSchema(z.array(unitDtoSchema), active, 'Некорректный ответ API', 'unit')
}
/** Проверяет полный список мест размещения. */
export function parseUnitPlacementList(data: unknown): UnitPlacementDto[] {
    return parseSchema(
        z.array(unitPlacementDtoSchema),
        unwrapList(data),
        'Некорректный ответ API',
        'unitPlacement',
    )
}

function unwrapList(data: unknown): unknown {
    if (data && typeof data === 'object' && !Array.isArray(data)) {
        if ('rows' in data) return data.rows
        if ('data' in data) return data.data
    }
    return data
}
