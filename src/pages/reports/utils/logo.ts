/** Приводит изображение к PNG с сохранением пропорций и ограничивает размер запроса. */
export async function readReportLogo(file: File) {
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 5 * 1024 * 1024)
        throw new Error('Выберите PNG или JPEG размером до 5 МБ')
    const bitmap = await createImageBitmap(file)
    try {
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Не удалось подготовить изображение')
        let scale = Math.min(1, 480 / bitmap.width, 180 / bitmap.height)
        for (let i = 0; i < 4; i++) {
            canvas.width = Math.max(1, Math.round(bitmap.width * scale))
            canvas.height = Math.max(1, Math.round(bitmap.height * scale))
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
            const data = canvas.toDataURL('image/png').split(',')[1]
            if (data && data.length <= 131072) return data
            scale *= 0.75
        }
        throw new Error('Выберите логотип меньшего размера')
    } finally {
        bitmap.close()
    }
}
