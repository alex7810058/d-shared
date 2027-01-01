import {z} from 'zod'

const sessionKey = 'diez.session'
const savedSessionSchema = z.object({userId: z.int(), token: z.string().min(1)})

export type SavedSession = z.infer<typeof savedSessionSchema>

/** Читает данные последнего входа из профиля приложения. */
export function readSavedSession(): SavedSession | undefined {
    try {
        const value = localStorage.getItem(sessionKey)
        if (!value) return undefined
        return savedSessionSchema.safeParse(JSON.parse(value)).data
    } catch {
        return undefined
    }
}

/** Сохраняет данные для входа после перезапуска или удаляет их при выходе. */
export function writeSavedSession(
    session: SavedSession | undefined,
    previous?: SavedSession,
): void {
    try {
        if (previous) {
            const saved = readSavedSession()
            if (saved?.userId !== previous.userId || saved.token !== previous.token) return
        }
        if (session) localStorage.setItem(sessionKey, JSON.stringify(session))
        else localStorage.removeItem(sessionKey)
    } catch {
        // Вход в текущем окне доступен и при отключённом хранилище.
    }
}
