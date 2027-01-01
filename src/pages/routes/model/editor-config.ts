import {z} from 'zod'

import {functionConfigFieldsSchema} from '@/entities/route'
import {jsonSchema} from '@/shared/lib/validation'

const numericField = z.union([z.number(), z.literal('')]).optional()
export const editorConfigFieldsSchema = functionConfigFieldsSchema.extend({
    upperFreq: numericField,
    size: numericField.nullable(),
    avgCount: numericField,
    filterFreq: numericField,
})
const flatSchema = editorConfigFieldsSchema.extend({
    standard: z.never().optional(),
    special: z.never().optional(),
    rms: z.never().optional(),
})
const wrappedSchema = z
    .object({
        standard: editorConfigFieldsSchema.optional(),
        special: editorConfigFieldsSchema.optional(),
        rms: editorConfigFieldsSchema.optional(),
    })
    .catchall(jsonSchema)
    .refine(
        (value) =>
            value.standard !== undefined || value.special !== undefined || value.rms !== undefined,
    )
export const editorConfigSchema = z.union([
    wrappedSchema,
    flatSchema,
    z.record(z.string(), z.never()),
])
export type EditorConfigFields = z.infer<typeof editorConfigFieldsSchema>
export type EditorConfig = z.infer<typeof editorConfigSchema>
