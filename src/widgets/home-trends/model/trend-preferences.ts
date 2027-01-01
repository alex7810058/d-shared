import {z} from 'zod'

export const trendGroups = [
    'Вибрация',
    'Дефекты',
    'Параметры A',
    'Параметры D',
    'Параметры U',
    'Параметры R',
    'СКЗ',
    'Скаляры',
    'Эксцесс',
    'СКЗ сигнала',
    'Пик сигнала',
] as const

// Полдня на шаг и одна начальная точка при лимите ответа Hub в 10 000 точек.
export const forecastDaysSchema = z.int().max(4999)
const preferencesSchema = z.object({
    start: z.iso.date().nullable().catch(null),
    end: z.iso.date().nullable().catch(null),
    group: z.enum(trendGroups).catch('Вибрация'),
    showSmoothed: z.boolean().catch(true),
    showForecast: z.boolean().catch(false),
    forecastDays: forecastDaysSchema.catch(10),
    selectedSupports: z.array(z.number().int().positive()).catch([]),
    selected: z.array(z.string().min(1)).catch([]),
})
export type TrendPreferences = z.infer<typeof preferencesSchema>

// При отказе записи в хранилище изменения видны и после перехода из настроек в тренды.
const pending = new Map<number, TrendPreferences>()

function storageKey(userId: number) {
    return `diez.workspace.${userId}.trends`
}

/** Читает настройки пользователя, отбрасывая повреждённые значения и недопустимый период. */
export function readTrendPreferences(userId: number | undefined): TrendPreferences {
    const defaults = preferencesSchema.parse({})
    if (userId === undefined) return defaults
    try {
        const raw: unknown =
            pending.get(userId) ?? JSON.parse(localStorage.getItem(storageKey(userId)) ?? '{}')
        const saved = preferencesSchema.parse(raw)
        const year = new Date().getFullYear()
        const validDate = (date: string | null) =>
            date !== null &&
            Number(date.slice(0, 4)) >= year - 100 &&
            Number(date.slice(0, 4)) <= year
        if (
            !saved.start ||
            !saved.end ||
            !validDate(saved.start) ||
            !validDate(saved.end) ||
            saved.start > saved.end
        ) {
            return {...saved, start: null, end: null, selected: [], selectedSupports: []}
        }
        return {
            ...saved,
            selectedSupports: [...new Set(saved.selectedSupports)],
            selected: [...new Set(saved.selected)],
        }
    } catch {
        return defaults
    }
}

/** Без новых значений повторяет отложенную запись. При отказе оставляет изменения в памяти. */
export function saveTrendPreferences(
    userId: number | undefined,
    value?: TrendPreferences,
): boolean {
    if (userId === undefined) return false
    const next = value ?? pending.get(userId)
    if (!next) return true
    try {
        localStorage.setItem(storageKey(userId), JSON.stringify(next))
        pending.delete(userId)
        return true
    } catch {
        pending.set(userId, next)
        return false
    }
}
