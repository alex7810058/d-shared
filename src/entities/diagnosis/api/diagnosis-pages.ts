type Cursor = {afterDate: string; afterRunId: number}

/** У старого API последняя доступная страница не подтверждает полноту архива. */
export function isPartialDiagnosisHistory(rows?: ReadonlyArray<{active?: boolean}>) {
    return rows?.length === 500 && rows[0]?.active === undefined
}

/** Дочитывает архив по точному времени и ID. Старый сервер отдаёт одну страницу без признака активности. */
export async function readDiagnosisPages<
    T extends {id: number; active?: boolean} & ({date: string} | {ts: string}),
>(
    size: number,
    load: (cursor: Partial<Cursor>, limit: number) => Promise<T[]>,
    signal?: AbortSignal,
) {
    const rows: T[] = []
    const ids = new Set<number>()
    let cursor: Partial<Cursor> = {}
    signal?.throwIfAborted()
    while (true) {
        const page = await load(cursor, size)
        signal?.throwIfAborted()
        const last = page.at(-1)
        if (!last) return rows
        if (last.active === undefined && size < 500 && page.length === size) return load({}, 500)
        for (const row of page) {
            if (ids.has(row.id)) throw new Error('Повтор записи на следующей странице истории')
            ids.add(row.id)
            rows.push(row)
        }
        if (page.length < size || last.active === undefined) return rows
        cursor = {afterDate: 'date' in last ? last.date : last.ts, afterRunId: last.id}
    }
}
