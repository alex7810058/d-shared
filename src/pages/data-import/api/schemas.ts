import {z} from 'zod'

import {jsonSchema, positiveIdSchema} from '@/shared/lib/validation'

const textError = 'Некорректное текстовое поле'
const countError = 'Некорректное количество или идентификатор'
export const importTextSchema = z.string({error: textError}).refine((value) => !!value.trim(), {
    error: textError,
})
export const importBooleanSchema = z.boolean({error: 'Некорректный статус операции'})
export const countSchema = z.int({error: countError}).nonnegative({error: countError})
export const receptionPointSchema = z.object(
    {
        sourcePointNumber: countSchema,
        routeItemId: countSchema.nullable(),
        state: importTextSchema,
    },
    {error: 'Некорректные данные об обмене'},
)

export const importCapabilitiesSchema = z
    .object({
        frontendApiContractVersion: z.union([z.literal(1), z.literal(2)]),
        measureRouteAcquisitionSupported: importBooleanSchema,
        routeBindingReadSupported: importBooleanSchema,
    })
    .catchall(jsonSchema)

export const routeBindingSchema = z
    .object({
        measureRouteId: positiveIdSchema,
        uid: positiveIdSchema,
        deviceKey: importTextSchema,
    })
    .catchall(jsonSchema)

// Только используемые поля приборного отчёта. Произвольные расширения сохраняются.
const deviceReceptionSchema = z
    .object({
        uid: positiveIdSchema.optional(),
        measureRouteId: positiveIdSchema.optional(),
        isSuccess: importBooleanSchema.optional(),
        noMeasuredData: importBooleanSchema.optional(),
        measuredPointCount: countSchema.optional(),
        points: z.array(receptionPointSchema).optional(),
        blockReasons: z.array(importTextSchema).optional(),
    })
    .catchall(jsonSchema)
export const receptionResponseSchema = z
    .object({
        deviceKey: importTextSchema,
        deviceType: importTextSchema,
        uid: positiveIdSchema,
        measureRouteId: positiveIdSchema,
        persistRequested: importBooleanSchema,
        writePerformed: importBooleanSchema,
        isSuccess: importBooleanSchema,
        blockReasons: z.array(importTextSchema),
        deviceReport: deviceReceptionSchema.nullish(),
    })
    .catchall(jsonSchema)

export type RouteBindingDto = z.infer<typeof routeBindingSchema>
export type ReceptionPointDto = z.infer<typeof receptionPointSchema>
