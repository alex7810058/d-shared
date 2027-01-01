import {z} from 'zod'

import {apiMethods} from '@/shared/api'
import {jsonSchema} from '@/shared/lib/validation'

const idError = 'Некорректный идентификатор в полученных данных'
export const routeIdSchema = z.int({error: idError}).positive({error: idError})
export const routeTextSchema = z.string({error: 'Некорректный текст в полученных данных'})
export const routeListSchema = z.array(z.unknown(), {error: 'Ожидался список в полученных данных'})
export const routeObjectSchema = z.record(z.string(), jsonSchema, {
    error: 'Ожидался объект в полученных данных',
})

const itemError = 'Некорректное состояние функции маршрута'
export const routeItemStateSchema = z.object({
    enabled: z.boolean({error: itemError}),
    sortOrder: z.int({error: itemError}).nonnegative({error: itemError}),
})

export const editorContractSchema = z.object({
    frontendApiContractVersion: z.literal(1),
    routeContractVersion: z.literal(5),
    saveUploadsToDevice: z.literal(false),
    methods: z.object({routeSave: z.literal(apiMethods.std500RouteSaveRequest)}),
})
export const synthesisContractSchema = z.object({
    frontendApiContractVersion: z.literal(2),
    methods: z.object({routeSave: z.literal(apiMethods.putMeasureRoute)}),
})
