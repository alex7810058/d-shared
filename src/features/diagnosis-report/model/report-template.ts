import {z} from 'zod'

export const reportProbability = z.enum(['малая', 'средняя', 'большая'])
export const reportBlocks = z.object({
    scheme: z.boolean(),
    vibration: z.boolean(),
    recommendations: z.boolean(),
    forecast: z.boolean(),
})
function reportLines(count: number) {
    return z
        .string()
        .refine(
            (value) =>
                !/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(value.replace(/\n/g, '')) &&
                value.split('\n').length <= count &&
                value.split('\n').every((line) => line.length <= 64),
            'Допустимо до ' + count + ' строк по 64 символа',
        )
}

export const reportAppearance = z.object({
    header: reportLines(3),
    footer: reportLines(2),
    logo: z.string().max(131072).optional(),
    logoFrom: z.int().positive().optional(),
    logoSide: z.enum(['left', 'right']),
    logoSize: z.enum(['small', 'large']),
    repeatHeader: z.boolean(),
    pageNumbers: z.boolean(),
})
export const reportDraftSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, 'Введите название шаблона')
        .max(120, 'Не более 120 символов')
        .refine((v) => !/[\p{Cc}]/u.test(v), 'Уберите управляющие символы'),
    minPrb: reportProbability,
    minStrength: z.number().nonnegative(),
    blocks: reportBlocks,
    appearance: reportAppearance.optional(),
})
export type ReportDraft = z.infer<typeof reportDraftSchema>
