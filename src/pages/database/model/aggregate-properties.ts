import {z} from 'zod'

import {machineSchema, machineIdSchema, masterShaftField} from '@/entities/machine-properties'

export const masterShaftSelectionSchema = z.object({
    contractVersion: z.literal(3),
    id: z.number().int().positive(),
    properties: z.object({masterShaftNo: z.number().int().nullable()}),
    availableMasterShafts: z.array(z.object({id: z.string(), number: z.number().int().nullable()})),
})

const unitIdSchema = machineIdSchema.min(1, 'Введите идентификатор агрегата.')

/** Разрешает оставить прежний ID старой записи при изменении других свойств. */
export function propertyFormSchema(
    savedUnitId: string,
    shafts?: Parameters<typeof masterShaftField>[0],
) {
    return machineSchema.extend({
        masterShaftNo: masterShaftField(shafts),
        unitid: unitIdSchema.or(z.literal(savedUnitId)),
        name: z
            .string()
            .max(500, 'Название не должно превышать 500 символов.')
            .refine((v) => !!v.trim(), 'Введите название агрегата.'),
    })
}

export type PropertyForm = z.infer<ReturnType<typeof propertyFormSchema>>
