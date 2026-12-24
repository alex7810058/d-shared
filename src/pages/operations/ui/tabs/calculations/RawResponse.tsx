/** Показывает полный JSON ответа сервера или ошибки без собственных сообщений. */
export function RawResponse({data}: {data: unknown}) {
    let text: string
    if (typeof data === 'string') {
        text = data
    } else {
        try {
            text = JSON.stringify(data, null, 2)
        } catch {
            text = String(data)
        }
    }

    return (
        <pre className="h-full overflow-auto rounded-lg bg-gray-5 p-4 text-xs whitespace-pre-wrap">
            {text}
        </pre>
    )
}
