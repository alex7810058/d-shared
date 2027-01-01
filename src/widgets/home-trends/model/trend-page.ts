import {z} from 'zod'

export const sheets = {A3: [297, 420], A4: [210, 297], A5: [148, 210]} as const
export const marginRange = {min: 0, max: 50} as const
const margin = z.number().int().min(marginRange.min).max(marginRange.max)
export const pageSchema = z.object({
    size: z.enum(['A3', 'A4', 'A5']),
    orientation: z.enum(['portrait', 'landscape']),
    left: margin,
    right: margin,
    top: margin,
    bottom: margin,
})
export type TrendPage = z.infer<typeof pageSchema>
export const defaultPage: TrendPage = {
    size: 'A4',
    orientation: 'landscape',
    left: 10,
    right: 10,
    top: 10,
    bottom: 10,
}

/** Возвращает размеры листа и рабочей области графика в миллиметрах. */
export function sheetArea(page: TrendPage) {
    const [short, long] = sheets[page.size]
    const [width, height] = page.orientation === 'landscape' ? [long, short] : [short, long]
    return {
        width,
        height,
        innerWidth: width - page.left - page.right,
        innerHeight: height - page.top - page.bottom,
    }
}
