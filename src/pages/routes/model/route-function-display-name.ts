export const routeFunctionDisplayNameLimit = 20

/** Читает сохранённое имя функции, включая исторические имена длиннее текущего лимита. */
export function normalizeRouteFunctionDisplayName(value: unknown): string | null {
    return typeof value === 'string' ? value.trim() || null : null
}
