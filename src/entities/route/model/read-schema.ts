import {z} from 'zod'

import {jsonSchema, positiveIdSchema} from '@/shared/lib/validation'

import {measurementConfigSchema} from './config-schema'
import {deviceSnapshotSchema, deviceExtensionSchema} from './device-metadata'

export {measurementConfigSchema} from './config-schema'

export const routeReadHeaderSchema = z
    .object({
        id: positiveIdSchema,
        uid: positiveIdSchema,
        routeContractVersion: z.literal(5),
        routeTypeId: positiveIdSchema.optional(),
        name: z.string().nullable().optional(),
        targetDeviceTypeCode: z.int().nullish(),
        deviceSnapshot: deviceSnapshotSchema.nullish(),
        deviceExtension: deviceExtensionSchema.nullish(),
    })
    .catchall(jsonSchema)

export const measureRouteItemSchema = z
    .object({
        id: positiveIdSchema,
        tagAddr: z.string().nullish(),
        enabled: z.boolean(),
        sortOrder: z.int().nonnegative(),
        measurementConfig: measurementConfigSchema,
        measurementConfigKind: z.enum(['standard', 'special', 'rms']).nullable().optional(),
        requiresConfigKindSelection: z.literal(true).optional(),
    })
    .catchall(jsonSchema)

export const routeItemIdentitySchema = measureRouteItemSchema.pick({id: true})
export type RouteReadHeaderDto = z.infer<typeof routeReadHeaderSchema>
