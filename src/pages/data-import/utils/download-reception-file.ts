/** Передаёт файл приёма в диспетчер скачивания приложения. */
export function downloadReceptionFile({blob, fileName}: {blob: Blob; fileName: string}) {
    const url = URL.createObjectURL(blob)
    const revoke = URL.revokeObjectURL.bind(URL)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.append(link)
    try {
        link.click()
    } finally {
        link.remove()
        setTimeout(() => revoke(url), 1000)
    }
}
