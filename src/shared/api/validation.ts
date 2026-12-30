type Parser<T> = (value: unknown, path: string) => T

function fail(path: string): never {
    throw new Error('Некорректный ответ API: ' + path)
}

/** Проверяет строковое поле ответа. */
export const stringValue: Parser<string> = (value, path) =>
    typeof value === 'string' ? value : fail(path)

/** Проверяет конечное числовое поле ответа. */
export const numberValue: Parser<number> = (value, path) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fail(path)

/** Проверяет явно переданное значение null. */
export const nullValue: Parser<null> = (value, path) => (value === null ? null : fail(path))

/**
 * Принимает null, undefined или строку. Отсутствующее значение
 * нормализуется в null — так тип поля остаётся string | null.
 */
export const nullableString: Parser<string | null> = (value, path) =>
    value === null || value === undefined ? null : stringValue(value, path)

/**
 * Приводит к number | null. Принимает:
 * - number (конечное)         → number
 * - string с числом ("10")    → number
 * - null, undefined           → null
 * - false, '', пустое         → null (для parent_id это «нет связи»)
 * Используется для ID-полей, которые сервер может отдать числом,
 * строкой или не отдать вовсе.
 */
export const numberOrNull: Parser<number | null> = (value, path) => {
    if (value === null || value === undefined) return null
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value)
        if (Number.isFinite(parsed)) return parsed
        return fail(path)
    }
    return null
}

/** Принимает boolean или его строковые/числовые представления */
export const booleanLike: Parser<boolean> = (value, path) =>
    typeof value === 'boolean'
        ? value
        : value === 'true' || value === 1
          ? true
          : value === 'false' || value === 0
            ? false
            : fail(path)

/** Проверяет каждый элемент массива с указанием индекса ошибки. */
export function arrayOf<T>(parse: Parser<T>): Parser<T[]> {
    return (value, path) =>
        Array.isArray(value)
            ? value.map((item: unknown, index) => parse(item, path + '[' + index + ']'))
            : fail(path)
}

/** Проверяет значение по одному из наблюдаемых вариантов типа. */
export function union<T extends Parser<unknown>[]>(...parsers: T): Parser<ReturnType<T[number]>> {
    return (value, path) => {
        for (const parse of parsers) {
            try {
                return parse(value, path) as ReturnType<T[number]>
            } catch {
                /* Проверяем следующий вариант. */
            }
        }
        return fail(path)
    }
}

/** Проверяет все поля DTO; новые серверные поля не мешают чтению известного контракта. */
export function objectOf<T extends object>(fields: {[K in keyof T]-?: Parser<T[K]>}): Parser<T> {
    return (value, path) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return fail(path)
        const result: Record<string, unknown> = {...value}
        for (const key of Object.keys(fields) as (keyof T & string)[]) {
            const parsed = fields[key]((value as Record<string, unknown>)[key], path + '.' + key)
            if (parsed !== undefined || Object.hasOwn(value, key)) result[key] = parsed
        }
        // Все известные поля проверены соответствующими парсерами выше.
        return result as T
    }
}

/** Извлекает поддерживаемую форму списка API и проверяет все записи, включая удалённые. */
export function parseList<T>(data: unknown, parse: Parser<T>, path: string): T[] {
    const value =
        data && typeof data === 'object' && !Array.isArray(data)
            ? 'rows' in data
                ? data.rows
                : 'data' in data
                  ? data.data
                  : data
            : data
    return arrayOf(parse)(value, path)
}
