import {z} from 'zod'

export const loginFormSchema = z.object({
    login: z
        .string()
        .min(1, 'Введите логин')
        .refine((value) => value.trim().length >= 3, {
            error: 'Минимум 3 символа',
        }),
    password: z
        .string()
        .min(1, 'Введите пароль')
        .refine((value) => value.length >= 3, {
            error: 'Минимум 3 символа',
        }),
})
