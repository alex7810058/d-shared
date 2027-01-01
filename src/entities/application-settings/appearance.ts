import {z} from 'zod'

const color = z.string().regex(/^#[0-9a-f]{6}$/i)

export const appearanceSchema = z.object({
    spectrumBackground: color,
    dialogBackground: color,
    windowBackground: color,
    activeLabelBackground: color,
    activeLabelText: color,
    inactiveLabelBackground: color,
    inactiveLabelText: color,
    harmonicsColor: color,
    fontFamily: z.string().trim().min(1),
    fontSize: z.number().positive(),
    bold: z.boolean(),
    italic: z.boolean(),
    underline: z.boolean(),
    strikeout: z.boolean(),
})

export type AppearanceSettings = z.infer<typeof appearanceSchema>

/** Начальные значения вкладки «Вид» в Legacy. Размер шрифта указан в пунктах. */
export const defaultAppearance: AppearanceSettings = {
    spectrumBackground: '#c0dcc0',
    dialogBackground: '#f0f0f0',
    windowBackground: '#c0dcc0',
    activeLabelBackground: '#0080c0',
    activeLabelText: '#000000',
    inactiveLabelBackground: '#c0dcc0',
    inactiveLabelText: '#000000',
    harmonicsColor: '#0080c0',
    fontFamily: 'Arial Cyr',
    fontSize: 10,
    bold: false,
    italic: false,
    underline: false,
    strikeout: false,
}

/** У оформления значения сброса совпадают с первым открытием. */
export const resetAppearance = {...defaultAppearance}
