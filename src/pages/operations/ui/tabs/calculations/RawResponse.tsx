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
        <pre className="bg-gray-5 h-full overflow-auto rounded-lg p-4 text-xs whitespace-pre-wrap">
            {text}
        </pre>
    )
}
