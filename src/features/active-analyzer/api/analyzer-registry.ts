import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {ActiveAnalyzer} from '../model/context'

const textError = 'Некорректное текстовое поле'
const countError = 'Некорректное количество или идентификатор'
const text = z.string({error: textError}).refine((value) => !!value.trim(), {error: textError})
const optionalText = z
    .union([z.literal('').transform(() => null), z.null(), text], {error: textError})
    .optional()
const device = z.object(
    {
        id: z.int({error: countError}).nonnegative({error: countError}),
        name: text,
        model_id: z.int({error: countError}).nonnegative({error: countError}).nullish(),
        physical_model: optionalText,
        device_type: optionalText,
        device_key: optionalText,
        transport: optionalText,
    },
    {error: 'Некорректные данные об обмене'},
)
const registry = z
    .array(device, {error: 'Некорректный список приборов'})
    .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, {
        error: 'Идентификаторы повторяются',
    })

export type RegisteredAnalyzer = ActiveAnalyzer & {
    family: string | null
    deviceKey: string | null
    transport: string | null
}

/** Распознаёт семейства с подключёнными контрактами обмена по типу или модели. */
export function identifyAnalyzerFamily(value: string) {
    const normalized = value.toUpperCase().replace(/[\s_\-/]/g, '')
    if (normalized === 'STD500' || normalized === 'СТД500') return 'STD500'
    if (normalized === 'STD3300' || normalized === 'СТД3300') return 'STD3300'
    return null
}

/** Читает реестр приборов и сохраняет модели без подключённого обмена. */
export async function getRegisteredAnalyzers() {
    const rows = await diezApi.request(
        {iface: apiIfaces.hub, method: apiMethods.getDevices, data: {scope: 'physical'}},
        (data) => parseSchema(registry, data),
    )
    const models = rows.some(
        (row) => !row.physical_model && !row.device_type && row.model_id != null,
    )
        ? await diezApi.request(
              {iface: apiIfaces.deviceModel, method: apiMethods.getList, data: {}},
              (data) =>
                  parseSchema(z.array(z.object({id: z.int().nonnegative(), name: text})), data),
          )
        : []
    return rows.map((row): RegisteredAnalyzer => {
        const model =
            row.physical_model ??
            row.device_type ??
            models.find(({id}) => id === row.model_id)?.name ??
            'Модель не указана'
        return {
            id: String(row.id),
            name: row.name,
            model,
            ...(row.model_id == null ? {} : {modelId: row.model_id}),
            deviceType: row.device_type ?? null,
            family: identifyAnalyzerFamily(row.device_type ?? '') ?? identifyAnalyzerFamily(model),
            deviceKey: row.device_key ?? null,
            transport: row.transport ?? null,
        }
    })
}
