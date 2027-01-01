import {z} from 'zod'

import {jsonSchema} from '@/shared/lib/validation'

const optionalNumber = z.number().optional()
const nullableNumber = z.number().nullable().optional()
const optionalText = z.string().optional()
const nullableText = z.string().nullable().optional()

// SRC-058: поля всех 302 непустых конфигураций; ограничения сохранения сюда не входят.
export const functionConfigFieldsSchema = z
    .object({
        direction: z.string(),
        fulcrumNo: z.number().nullable(),
        mode: optionalText,
        size: nullableNumber,
        input: nullableText,
        scale: nullableText,
        units: optionalText,
        avgCount: optionalNumber,
        inputKind: optionalText,
        upperFreq: optionalNumber,
        deviceType: optionalText,
        filterFreq: optionalNumber,
        frequencyBand: nullableText,
        unitChannelNo: nullableNumber,
        spectrumVariant: nullableText,
        deviceId: optionalNumber,
        fulcrumId: optionalText,
        warnLimit: nullableNumber,
        alarmLimit: nullableNumber,
        signalValueType: nullableText,
        synchronization: nullableText,
        sumCoef: nullableNumber,
        // Непустое значение в исследовании не получено; конкретный тип не предполагается.
        frequencyComment: jsonSchema.optional(),
        std3300Parameters: z
            .array(
                z
                    .object({
                        slot: z.number(),
                        flags: z.number(),
                        typeId: z.number(),
                        dimension: z.number(),
                        levelsRaw: z.array(z.number()),
                        paramsRaw: z.array(z.number()),
                        channelMask: z.number(),
                    })
                    .catchall(jsonSchema),
            )
            .optional(),
        legacyGainField: optionalNumber,
        legacyInputField: optionalNumber,
        legacyScaleField: optionalNumber,
        legacySynchField: optionalNumber,
        legacyDirectionField: optionalNumber,
        legacyAggregateIdentity: optionalText,
        // Известные дополнительные поля диагностических функций того же представления.
        comment: optionalText,
        harmonicNo: optionalNumber,
    })
    .catchall(jsonSchema)

// Запрет ключей обёртки в плоской ветке исключает обход проверки вложенных полей.
export const flatConfigSchema = functionConfigFieldsSchema.extend({
    standard: z.never().optional(),
    special: z.never().optional(),
    rms: z.never().optional(),
})
export const wrappedConfigSchema = z
    .object({
        standard: functionConfigFieldsSchema.optional(),
        special: functionConfigFieldsSchema.optional(),
        rms: functionConfigFieldsSchema.optional(),
    })
    .catchall(jsonSchema)
    .refine(
        (value) =>
            value.standard !== undefined || value.special !== undefined || value.rms !== undefined,
    )
export const measurementConfigSchema = z.union([
    wrappedConfigSchema,
    flatConfigSchema,
    z.record(z.string(), z.never()),
])
