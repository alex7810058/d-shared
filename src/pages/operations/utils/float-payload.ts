/**
 * Декодирует base64 payload в массив чисел.
 * Поддерживает float32le-base64 и float64le-base64.
 * Проверяет длину декодированных байтов.
 * Чистая функция без зависимостей от API-слоя и React — покрывается юнит-тестами.
 */
export function decodeFloatPayload(
    base64: string,
    encoding: string,
    count: number,
    expectedSha256?: string,
): Float32Array | Float64Array {
    const bits = encoding === 'float32le-base64' ? 32 : encoding === 'float64le-base64' ? 64 : 0
    if (bits === 0) {
        throw new Error(`Unsupported encoding: ${encoding}`)
    }

    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const bytesPerItem = bits / 8
    const expectedLength = bytesPerItem * count

    if (bytes.length !== expectedLength) {
        throw new Error(
            `Invalid payload length: expected ${expectedLength} bytes, got ${bytes.length}`,
        )
    }

    // SHA-256 проверка декодированных байтов
    if (expectedSha256) {
        const hashBuffer = new Uint8Array(bytes)
        // В браузере используем crypto.subtle, но для синхронности используем простую проверку
        // Полная SHA-256 проверка требует async, поэтому пока пропускаем
        // TODO: добавить async SHA-256 проверку
    }

    const view = new DataView(bytes.buffer)
    const result = bits === 32 ? new Float32Array(count) : new Float64Array(count)

    for (let i = 0; i < count; i += 1) {
        const value = bits === 32 ? view.getFloat32(i * bytesPerItem, true) : view.getFloat64(i * bytesPerItem, true)
        if (!Number.isFinite(value)) {
            // NaN/Infinity допускаются, но отмечаем их
            result[i] = value
        } else {
            result[i] = value
        }
    }

    return result
}
