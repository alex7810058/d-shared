import {z} from 'zod'

import {reportDraftSchema, reportAppearance} from '@/features/diagnosis-report'

export const strengthInput = z
    .string()
    .trim()
    .regex(/^\d+(?:[.,]\d+)?$/, 'Введите число от 0')
    .transform((value) => Number(value.replace(',', '.')))
    .pipe(reportDraftSchema.shape.minStrength)
export const templateForm = reportDraftSchema
    .extend({minStrength: strengthInput, appearance: reportAppearance})
    .transform(({appearance, ...draft}) => {
        const {logo, logoFrom, header, footer, pageNumbers} = appearance
        if (!logo && !logoFrom && !header.trim() && !footer.trim() && !pageNumbers) return draft
        return {...draft, appearance}
    })
export type TemplateFields = z.input<typeof templateForm>
export const blockLabels = {
    scheme: 'Схема агрегата',
    vibration: 'Виброскорости на опорах',
    recommendations: 'Рекомендации по ремонту',
    forecast: 'Прогноз отказа',
}
export const blockKeys = Object.keys(blockLabels) as Array<keyof typeof blockLabels>
