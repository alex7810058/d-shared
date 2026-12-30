import {z} from 'zod'

import {jsonObjectSchema, jsonSchema} from '@/shared/lib/validation'

import type {
    UnitBlockPlacementDto,
    UnitBlockTypeDto,
    UnitBlockDto,
    UnitShaftPlacementDto,
    UnitShaftDto,
    UnitFulcrumShaftDto,
    UnitFulcrumPlacementDto,
    UnitFulcrumDto,
    UnitBearingDto,
    UnitTransmissionPlacementDto,
    UnitTransmissionDto,
    UnitSupplementDto,
    UnitPossibleDefectDto,
} from '../model/unit-components'

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitBlockPlacementDtoSchema: z.ZodType<UnitBlockPlacementDto> = z.looseObject({
    cinematic: z.string().optional(),
    functional: z.string().optional(),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitBlockTypeDtoSchema: z.ZodType<UnitBlockTypeDto> = z.looseObject({
    label: z.string(),
    value: z.string(),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitBlockDtoSchema: z.ZodType<UnitBlockDto> = z.looseObject({
    id: z.string(),
    name: z.string(),
    placement: unitBlockPlacementDtoSchema,
    lowerBound: z.union([z.string(), z.number()]).optional(),
    upperBound: z.union([z.string(), z.number()]).optional(),
    first_shaft: z.union([z.string(), z.number()]),
    maxVibration: z.string().optional(),
    first_fulcrum: z.union([z.string(), z.number()]),
    maintenancePeriod: z.string().optional(),
    image: z.null().optional(),
    number: z.union([z.string(), z.number()]).optional(),
    blockNumber: z.union([z.string(), z.number()]).optional(),
    btwRepair: z.union([z.string(), z.number()]).nullish(),
    foMin: z.union([z.string(), z.number()]).nullish(),
    foMax: z.union([z.string(), z.number()]).nullish(),
    type: z.union([unitBlockTypeDtoSchema, z.string(), z.number()]).optional(),
    leadingShaft: z.union([z.string(), z.number()]).optional(),
    leadingFulcrum: z.union([z.string(), z.number()]).optional(),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitShaftPlacementDtoSchema: z.ZodType<UnitShaftPlacementDto> = z.looseObject({
    cinematic: z.string(),
    functional: z.string(),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitShaftDtoSchema: z.ZodType<UnitShaftDto> = z.looseObject({
    id: z.string(),
    _fulcrum_placements: z.union([jsonObjectSchema, z.array(jsonSchema)]).optional(),
    name: z.string().optional(),
    block: z.string().optional(),
    index: z.string().optional(),
    isNew: z.boolean().optional(),
    number: z.string().optional(),
    placement: unitShaftPlacementDtoSchema.optional(),
    is_leading: z.boolean().optional(),
    calculationMode: z.string().optional(),
    drivingShaft: z.string().nullable().optional(),
    transmission: z.string().nullable().optional(),
    _texts: z.array(jsonSchema).optional(),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitFulcrumShaftDtoSchema: z.ZodType<UnitFulcrumShaftDto> = z.looseObject({
    label: z.string(),
    value: z.string(),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitFulcrumPlacementDtoSchema: z.ZodType<UnitFulcrumPlacementDto> = z.looseObject({
    functional: z.string(),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitFulcrumDtoSchema: z.ZodType<UnitFulcrumDto> = z.looseObject({
    id: z.string(),
    name: z.string(),
    shaft: z.union([z.string(), unitFulcrumShaftDtoSchema]),
    axialSensitivity: z.union([z.string(), z.number()]),
    verticalSensitivity: z.union([z.string(), z.number()]),
    horizontalSensitivity: z.union([z.string(), z.number()]),
    block: z.string().optional(),
    isNew: z.boolean().optional(),
    number: z.union([z.string(), z.number()]).optional(),
    placement: unitFulcrumPlacementDtoSchema.optional(),
})

const numericId = z.union([z.number(), z.string().regex(/^\d+$/)])

/** Читает обе формы ссылки без выбора одной из них при конфликте. */
export const unitBearingDtoSchema: z.ZodType<UnitBearingDto> = z.looseObject({
    id: z.string(),
    cid: z.string().optional(),
    ciid: z.string().optional(),
    kind: z.string(),
    isNew: z.boolean().optional(),
    d_in_mm: z.number().optional(),
    fulcrum: z.string().nullish(),
    fulcrumId: z.string().nullish(),
    d_out_mm: z.number().optional(),
    d_roller_mm: z.number().optional(),
    rollers_cnt: z.number().optional(),
    catalogItemId: numericId.optional(),
    bearingSearchName: z.string().optional(),
    contact_angle_deg: z.union([z.number(), z.string()]).optional(),
    d_shaft_mm: z.number().optional(),
    thrust_pad_cnt: z.number().optional(),
    journal_pad_cnt: z.number().optional(),
    axial_clearance_mm: z.number().optional(),
    radial_clearance_mm: z.number().optional(),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitTransmissionPlacementDtoSchema: z.ZodType<UnitTransmissionPlacementDto> =
    z.looseObject({
        functional: z.string(),
    })

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitTransmissionDtoSchema: z.ZodType<UnitTransmissionDto> = z.looseObject({
    id: z.string(),
    name: z.string(),
    type: z.string(),
    block: z.string().optional(),
    isNew: z.boolean(),
    ratio: z.string(),
    slave: z.string(),
    master: z.string(),
    number: z.number(),
    placement: unitTransmissionPlacementDtoSchema.optional(),
    drivenElement: z.union([z.string(), z.number()]),
    drivingElement: z.union([z.string(), z.number()]),
    transmissionRatio: z.string(),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitSupplementDtoSchema: z.ZodType<UnitSupplementDto> = z.looseObject({
    id: z.string(),
    kind: z.string(),
    type: z.string(),
    count: z.string(),
    isNew: z.boolean(),
    shaft: z.string(),
    npoles: z.union([z.string(), z.number()]),
    nblades: z.union([z.string(), z.number()]),
    nlamels: z.string(),
    nsticks: z.union([z.string(), z.number()]),
})

/** Проверяет наблюдаемую структуру вложенной записи агрегата. */
export const unitPossibleDefectDtoSchema: z.ZodType<UnitPossibleDefectDto> = z.looseObject({
    id: z.string().optional(),
    name: z.string().optional(),
    number: z.union([z.string(), z.number()]).optional(),
    fulcrums: z.array(z.string()).optional(),
    fulcrumIds: z.array(z.string()).optional(),
    is_active: z.boolean().optional(),
    isSelected: z.boolean().optional(),
    fulcrum_ids: z.array(z.string()).optional(),
    diag_state_id: numericId.optional(),
    nativeWorkingDsId: z.string().optional(),
    processorSourceId: numericId.optional(),
    processorSourceSha256: z.string().optional(),
    nativeAssignmentRemoved: z.boolean().optional(),
    isNew: z.boolean().optional(),
    block: z.string().optional(),
})
