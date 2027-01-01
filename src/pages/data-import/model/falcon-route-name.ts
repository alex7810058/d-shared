import {z} from 'zod'

/** Проверяет имя задания, которое принимают запись и экспорт Falcon. */
export const falconRouteNameSchema = z
    .string()
    .trim()
    .min(1, 'Укажите название маршрута.')
    .refine((value) => !/[\t\r\n\0]/.test(value), 'Уберите табуляцию и переносы строк из названия.')
