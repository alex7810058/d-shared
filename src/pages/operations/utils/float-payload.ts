export function decodeFloatPayload(
    base64: string,
    encoding: string,
    count: number,
): Float32Array | Float64Array {
    if (!Number.isSafeInteger(count) || count < 0) {
        throw new Error(`Invalid sample count: ${count}`)
    }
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

    const view = new DataView(bytes.buffer)
    const result = bits === 32 ? new Float32Array(count) : new Float64Array(count)
    for (let i = 0; i < count; i += 1) {
        result[i] =
            bits === 32
                ? view.getFloat32(i * bytesPerItem, true)
                : view.getFloat64(i * bytesPerItem, true)
    }
    return result
}
