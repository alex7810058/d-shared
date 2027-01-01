import {z} from 'zod'

import {parseSchema} from '@/shared/lib/validation'

import type {UserSession} from './types'

const loginResponseSchema = z.object({
    id: z.int(),
    login: z.string().min(1),
    token: z.string().min(1),
    roles: z.unknown().optional(),
    full_name: z
        .unknown()
        .optional()
        .transform((value) => (typeof value === 'string' && value ? value : undefined)),
})

/** Проверяет ответ входа и оставляет только поля, необходимые для сессии. */
export function parseLoginResponse(data: unknown): UserSession {
    if (data === null) throw new Error('Неверный логин или пароль')
    const response = parseSchema(loginResponseSchema, data, 'Некорректный ответ авторизации')
    const name = response.full_name ?? response.login
    // API возвращает прямые назначения ролей. Номер 0 зарезервирован за суперадминистратором.
    const superAdmin = Array.isArray(response.roles) && response.roles.includes(0)
    return {
        token: response.token,
        user: {
            id: response.id,
            login: response.login,
            name,
            ...(superAdmin ? {isSuperAdministrator: true} : {}),
        },
    }
}
