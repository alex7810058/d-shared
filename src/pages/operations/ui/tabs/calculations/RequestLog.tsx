export interface RequestLogEntry {
    id: number
    timestamp: string
    method: string
    direction: 'request' | 'response' | 'error'
    data: unknown
}

interface RequestLogProps {
    entries: RequestLogEntry[]
}

/** Лог API-запросов и ответов сервера под графиком. */
export function RequestLog({entries}: RequestLogProps) {
    if (entries.length === 0) {
        return (
            <div className="rounded-lg bg-gray-5 p-3 text-xs text-gray-500 italic">
                Лог пуст. Нажмите «Старт» для первого запроса.
            </div>
        )
    }

    return (
        <div className="min-w-0 max-w-full overflow-hidden rounded-lg bg-gray-5 p-3">
            <div className="mb-2 text-xs font-semibold text-gray-600">Лог запросов</div>
            <div className="min-w-0 space-y-2">
                {entries.map((entry) => (
                    <div
                        key={entry.id}
                        className="min-w-0 rounded border border-gray-10 bg-white p-2 text-xs"
                    >
                        <div className="mb-1 flex items-center justify-between">
                            <span
                                className={
                                    entry.direction === 'request'
                                        ? 'font-medium text-blue-600'
                                        : entry.direction === 'response'
                                          ? 'font-medium text-green-600'
                                          : 'font-medium text-red-600'
                                }
                            >
                                {entry.direction === 'request'
                                    ? '→ ЗАПРОС'
                                    : entry.direction === 'response'
                                      ? '← ОТВЕТ'
                                      : '✕ ОШИБКА'}
                            </span>
                            <span className="text-gray-400">{entry.timestamp}</span>
                        </div>
                        <div className="mb-1 font-mono text-gray-700">{entry.method}</div>
                        <pre className="max-h-40 overflow-auto rounded bg-gray-5 p-2 font-mono text-[10px] break-all whitespace-pre-wrap">
                            {typeof entry.data === 'string'
                                ? entry.data
                                : JSON.stringify(entry.data, null, 2)}
                        </pre>
                    </div>
                ))}
            </div>
        </div>
    )
}
