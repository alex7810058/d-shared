function idOf(value: unknown): unknown {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as {id?: unknown}).id
        : undefined
}

/** Вставляет новые дефекты после выбранного или в конец массива. */
export function insertDefects<T>(source: T[], added: T[], selectedId?: string): T[] {
    const index =
        selectedId === undefined ? -1 : source.findIndex((item) => idOf(item) === selectedId)
    const position = index < 0 ? source.length : index + 1
    return [...source.slice(0, position), ...added, ...source.slice(position)]
}

/** Перемещает дефект до или после целевого элемента. */
export function moveDefect<T>(source: T[], id: string, targetId: string, after: boolean): T[] {
    const from = source.findIndex((item) => idOf(item) === id)
    const target = source.findIndex((item) => idOf(item) === targetId)
    if (from < 0 || target < 0 || from === target) return source
    const result = source.slice()
    const [item] = result.splice(from, 1)
    const at = result.findIndex((row) => idOf(row) === targetId)
    result.splice(at + Number(after), 0, item!)
    return result
}
