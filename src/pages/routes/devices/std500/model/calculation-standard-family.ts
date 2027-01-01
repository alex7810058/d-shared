import {z} from 'zod'

export const calculationStandardFamilySchema = z.enum(['STD500', 'STD510', 'STD3300', 'FALCON'])
export type CalculationStandardFamily = z.infer<typeof calculationStandardFamilySchema>
export type DeviceCalculationFamily = 'STD3300' | 'FALCON'

/** Определяет стандарт, который использует основной маршрут и приборные параметры. */
export function hasDeviceCalculationProfile(
    family: CalculationStandardFamily | undefined,
): family is DeviceCalculationFamily {
    return family === 'STD3300' || family === 'FALCON'
}

/** Возвращает прибор для стандарта DiesSP с отдельными ID расчётных функций. */
export function calculationStandardFamily(
    raw: Record<string, unknown> | undefined,
): CalculationStandardFamily | undefined {
    if (raw?.falconCalculationStandard === true) return 'FALCON'
    if (raw?.std3300CalculationStandard === true) return 'STD3300'
    if (raw?.std510CalculationStandard === true) return 'STD510'
    if (raw?.std500CalculationStandard === true) return 'STD500'
}

/** Возвращает версию стандартного состава, которую сервер проверяет при замене. */
export function calculationStandardRevision(raw: Record<string, unknown> | undefined) {
    return calculationRevisionSchema.safeParse(raw?.standardCalculationRevision).data
}

/** Возвращает ревизию замены с учётом смены прибора основного маршрута. */
export function calculationReplacementRevision(raw: Record<string, unknown> | undefined) {
    return calculationRevisionSchema.safeParse(
        raw?.standardCalculationReplacementRevision ?? raw?.standardCalculationRevision,
    ).data
}

const calculationRevisionSchema = z
    .string()
    .regex(/^[a-f0-9]{64}$/i)
    .transform((value) => value.toUpperCase())

const legacyCalculationReplacementSchema = z.object({
    family: calculationStandardFamilySchema,
    revision: calculationRevisionSchema,
})

/** Читает действительный признак замены состава старого расчёта V5. */
export function readLegacyCalculationReplacement(raw: Record<string, unknown> | undefined) {
    return legacyCalculationReplacementSchema.safeParse(raw?.legacyCalculationReplacement).data
}

/** Возвращает подпись прибора для диалога исходного сигнала. */
export function calculationStandardDeviceLabel(family: CalculationStandardFamily) {
    return family === 'FALCON' ? 'Falcon' : family.replace('STD', 'СТД-')
}
