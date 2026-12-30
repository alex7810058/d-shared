import {z} from 'zod'

export const positiveIdSchema = z.int({error: 'Некорректный идентификатор'}).positive({
    error: 'Некорректный идентификатор',
})
export const jsonSchema = z.json({error: 'Ответ содержит некорректное значение JSON'})
export const jsonObjectSchema = z.record(z.string(), jsonSchema)

/** Проверяет схему, сохраняя сообщения приложения и при необходимости путь до поля. */
export function parseSchema<T extends z.ZodType>(
    schema: T,
    value: unknown,
    message?: string,
    root?: string,
): z.output<T> {
    const result = schema.safeParse(value)
    if (result.success) return result.data
    const issue = result.error.issues[0]!
    const path =
        root === undefined
            ? ''
            : root +
              issue.path
                  .map((part) => (typeof part === 'number' ? '[' + part + ']' : '.' + String(part)))
                  .join('')
    throw new Error((message ?? issue.message) + (path ? ': ' + path : ''))
}
