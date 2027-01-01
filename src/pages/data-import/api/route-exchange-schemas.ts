import {z} from 'zod'

import {jsonObjectSchema, positiveIdSchema} from '@/shared/lib/validation'

import {importTextSchema} from './schemas'

export const exchangeTargetSchema = z.object({
    family: z.enum(['STD500', 'STD3300']),
    deviceKey: importTextSchema,
})
export const routeTaskInputSchema = z.object({
    routeName: z.string().trim().min(1, 'Введите название задания'),
    selections: z
        .array(z.object({uid: positiveIdSchema, measureRouteId: positiveIdSchema}))
        .min(1, 'Добавьте маршрут в задание'),
})
export const channelModeSchema = z.object({usedChannels: z.literal([1, 2])})
const usedChannelsSchema = channelModeSchema.shape.usedChannels.optional()
const upload3300InputSchema = exchangeTargetSchema.extend({
    family: z.literal('STD3300'),
    ...routeTaskInputSchema.shape,
    usedChannels: usedChannelsSchema,
    routeName: routeTaskInputSchema.shape.routeName.max(
        40,
        'Название маршрута должно содержать не больше 40 символов',
    ),
})
const legacy3300UploadInputSchema = exchangeTargetSchema.extend({
    family: z.literal('STD3300'),
    uid: positiveIdSchema,
    measureRouteId: positiveIdSchema,
    savedRouteName: importTextSchema,
})
const upload500InputSchema = exchangeTargetSchema.extend({
    family: z.literal('STD500'),
    ...routeTaskInputSchema.shape,
})
export const uploadInputSchema = z.union([
    upload3300InputSchema,
    legacy3300UploadInputSchema,
    upload500InputSchema,
])
export const exchangeReportSchema = z
    .object({
        isSuccess: z.boolean(),
        deviceType: z.enum(['STD500', 'STD3300']),
        deviceKey: importTextSchema,
        blockReasons: z.array(z.string()),
        deviceReport: jsonObjectSchema.nullable(),
    })
    .catchall(z.json())
const shaSchema = z.string().regex(/^[a-fA-F0-9]{64}$/)
const preparedArm = {arm: jsonObjectSchema, semanticSha256: shaSchema}
export const preparedUploadSchema = z.union([
    upload3300InputSchema.extend(preparedArm),
    legacy3300UploadInputSchema.extend(preparedArm),
    upload500InputSchema.extend({armToken: importTextSchema, semanticSha256: shaSchema}),
])
export const legacyUploadArmSchema = z
    .object({
        semanticSha256: shaSchema,
        deviceId: importTextSchema,
        routeName: importTextSchema,
        uid: positiveIdSchema,
        measureRouteId: positiveIdSchema,
    })
    .catchall(z.json())
export const uploadArmSchema = z
    .object({
        semanticSha256: z.string().regex(/^[a-fA-F0-9]{64}$/),
        deviceId: importTextSchema,
        routeName: z.string().min(1),
        selections: routeTaskInputSchema.shape.selections,
        usedChannels: usedChannelsSchema,
    })
    .catchall(z.json())
