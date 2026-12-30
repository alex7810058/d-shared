interface CalculationsStatePanelProps {
    isPending: boolean
    status: string | null
    runId: string | null
    cacheRetained: boolean | null
    saveSupported: boolean | null
    failuresCount: number | null
    displayStatus: string | null
    displayReason: string | null
    error?: Error | null
    onRetry?: () => void
}

/** Правая панель «Состояние»: ключевые поля последнего ответа. */
export function CalculationsStatePanel({
    isPending,
    status,
    runId,
    cacheRetained,
    saveSupported,
    failuresCount,
    displayStatus,
    displayReason,
    error = null,
    onRetry,
}: CalculationsStatePanelProps) {
    return (
        <div
            aria-label="Состояние"
            className="flex flex-1 flex-col rounded-xl bg-white shadow-[0_1px_2px_rgb(0_0_0/0.1)]"
        >
            <div className="bg-blue-20 flex items-center justify-between rounded-tl-lg rounded-tr-lg px-4">
                <div className="py-1.5 text-sm font-semibold">Состояние</div>
            </div>
            <div className="flex-1 rounded-br-lg rounded-bl-lg p-4">
                {isPending ? (
                    <div className="text-sm text-gray-500">Выполняется запрос…</div>
                ) : error ? (
                    <div className="space-y-3">
                        <div className="text-sm text-red-600">{error.message}</div>
                        {onRetry && (
                            <button
                                type="button"
                                onClick={onRetry}
                                className="rounded-md bg-blue-20 px-3 py-1.5 text-sm font-medium hover:bg-gray-10"
                            >
                                Перечитать и повторить
                            </button>
                        )}
                    </div>
                ) : status === null ? (
                    <div className="text-sm text-gray-500 italic">Нет данных</div>
                ) : (
                    <dl className="space-y-1 text-sm">
                        <div className="flex justify-between">
                            <dt className="text-gray-500">status</dt>
                            <dd className="font-medium">{status}</dd>
                        </div>
                        {runId !== null && (
                            <div className="flex justify-between">
                                <dt className="text-gray-500">runId</dt>
                                <dd className="font-mono text-xs">{runId.slice(0, 8)}…</dd>
                            </div>
                        )}
                        {cacheRetained !== null && (
                            <div className="flex justify-between">
                                <dt className="text-gray-500">cacheRetained</dt>
                                <dd>{String(cacheRetained)}</dd>
                            </div>
                        )}
                        {saveSupported !== null && (
                            <div className="flex justify-between">
                                <dt className="text-gray-500">saveSupported</dt>
                                <dd>{String(saveSupported)}</dd>
                            </div>
                        )}
                        {failuresCount !== null && failuresCount > 0 && (
                            <div className="flex justify-between">
                                <dt className="text-gray-500">failures</dt>
                                <dd className="text-red-600">{failuresCount}</dd>
                            </div>
                        )}
                        {displayStatus !== null && (
                            <div className="flex justify-between">
                                <dt className="text-gray-500">display</dt>
                                <dd className="font-medium">{displayStatus}</dd>
                            </div>
                        )}
                        {displayReason !== null && (
                            <div className="flex justify-between">
                                <dt className="text-gray-500">причина</dt>
                                <dd className="text-red-600">{displayReason}</dd>
                            </div>
                        )}
                    </dl>
                )}
            </div>
        </div>
    )
}
