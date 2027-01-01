/** Кодирует порцию бинарного файла перед передачей через API. */
export function encodeReceptionChunk(bytes: ArrayBuffer) {
    const view = new Uint8Array(bytes)
    let binary = ''
    for (let offset = 0; offset < view.length; offset += 8192) {
        binary += String.fromCharCode(...view.subarray(offset, offset + 8192))
    }
    return btoa(binary)
}
