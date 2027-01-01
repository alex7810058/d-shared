import {z} from 'zod'

export const resources = {
    reportOptions: z
        .array(z.object({id: z.int(), name: z.string(), vertical: z.int(), horizontal: z.int()}))
        .optional(),
    counts: z
        .object({
            blocks: z.int().nonnegative(),
            shafts: z.int().nonnegative(),
            fulcrums: z.int().nonnegative(),
        })
        .optional(),
}
export const machineIdSchema = z
    .string()
    .max(100, 'Идентификатор не должен превышать 100 символов.')
    .regex(/^\S*$/, 'Идентификатор не должен содержать пробелы.')

export const machineSchema = z.object({
    name: z
        .string()
        .max(500, 'Название не должно превышать 500 символов.')
        .refine((v) => !v || !!v.trim(), 'Введите название машины.'),
    unitid: machineIdSchema,
    isVertical: z.boolean(),
    monitoring: z.boolean(),
    maxInspectIntervalDays: z
        .int({error: 'Введите целое число дней.'})
        .min(0, 'Укажите число от 0 до 32767.')
        .max(32767, 'Укажите число от 0 до 32767.'),
    masterShaftNo: z.int().nullable(),
    reportId: z.int(),
})
export type MachineValues = z.infer<typeof machineSchema>
export type ShaftOption = {number: number | null; blockId: string; id: string}
/** При наличии валов разрешает выбрать только один из их доступных номеров. */
export function masterShaftField(shafts: ShaftOption[] = []) {
    return machineSchema.shape.masterShaftNo.refine(
        (value) =>
            !shafts.length || (value !== null && shafts.some((shaft) => shaft.number === value)),
        'Выберите задающий вал.',
    )
}
export type Counts = z.infer<typeof resources.counts>
