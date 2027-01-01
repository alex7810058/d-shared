import {z} from 'zod'

export const manualInputsSchema = z.array(
    z.object({
        key: z.string().regex(/^[a-f\d]{64}$/i),
        pointNo: z.number().int().nullable(),
        targetNo: z.number().int(),
        name: z.string().min(1),
        initialValue: z.number().optional().catch(undefined),
    }),
)
export type ManualInput = z.infer<typeof manualInputsSchema>[number]
export type ManualValue = {key: string; value: number}

const numeric = z
    .string()
    .trim()
    .transform((value) => value.replace(',', '.'))
    .refine(
        (value) =>
            !value ||
            (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) &&
                Number.isFinite(Math.fround(Number(value)))),
        'Введите число или оставьте поле пустым',
    )
    .transform((value) => (value ? Number(value) : null))

export const manualFormSchema = z.object({values: z.array(numeric)})
