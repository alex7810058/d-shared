import {z} from 'zod'

import type {defectTargets} from './defect-targets'
export const defectPropertiesSchema = z.object({
    name: z.string().trim().min(1, 'Введите название состояния.'),
    targetClassId: z.int().positive(),
    targetNumber: z.number().int().min(1).max(32767),
})

export type DefectProperties = z.infer<typeof defectPropertiesSchema>
export type DefectPropertyDraft = {
    values: DefectProperties
    targets: ReturnType<typeof defectTargets>
}
