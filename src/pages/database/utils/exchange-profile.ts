import {z} from 'zod'

const settings = z.object({
    direction: z.enum(['etalon-to-unit', 'unit-to-etalon']),
    mask: z.int().min(0).max(15),
    enterprise: z.string().optional(),
    room: z.string().optional(),
    unit: z.string().optional(),
    enterpriseLevel: z.string().optional(),
    roomLevel: z.string().optional(),
})
type Settings = z.infer<typeof settings>

/** Восстанавливает выбор оператора. При первом открытии отмечены только рисунки. */
export function readExchangeProfile(userId?: number): Settings {
    if (userId) {
        try {
            const result = settings.safeParse(
                JSON.parse(localStorage.getItem('diez.exchange.' + userId) ?? 'null'),
            )
            if (result.success) return result.data
        } catch {
            // Отсутствие профиля не мешает обмену.
        }
    }
    return {direction: 'etalon-to-unit', mask: 1}
}

/** Запоминает только настройки выбора, без содержимого агрегатов и планов записи. */
export function saveExchangeProfile(userId: number | undefined, changes: Partial<Settings>) {
    if (!userId) return
    try {
        localStorage.setItem(
            'diez.exchange.' + userId,
            JSON.stringify({...readExchangeProfile(userId), ...changes}),
        )
    } catch {
        // Локальное хранилище может быть недоступно.
    }
}
