import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

const buffer = z.object({
    type: z.literal('Buffer'),
    data: z.array(z.number().int().min(0).max(255)),
})
const row = z.object({
    uid: z.union([z.number(), z.string()]),
    kind: z.string(),
    contents: z.union([z.string(), buffer, z.null()]),
    deleted_at: z.string().nullish(),
})

function decodeContents(data: number[]): string {
    const bytes = new Uint8Array(data)
    const signature = (start: number[]) => start.every((value, index) => bytes[index] === value)
    const mime = signature([137, 80, 78, 71, 13, 10, 26, 10])
        ? 'image/png'
        : signature([255, 216, 255])
          ? 'image/jpeg'
          : signature([71, 73, 70, 56])
            ? 'image/gif'
            : signature([82, 73, 70, 70]) && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
              ? 'image/webp'
              : signature([66, 77])
                ? 'image/bmp'
                : ''
    if (!mime) return new TextDecoder('utf-8', {fatal: true}).decode(bytes)
    let binary = ''
    for (let i = 0; i < bytes.length; i += 8192)
        binary += String.fromCharCode(...bytes.slice(i, i + 8192))
    return `data:${mime};base64,${btoa(binary)}`
}

export const schemeImagesApi = {
    /** Создаёт, заменяет или помечает удалённым изображение схемы. */
    async save(uid: number, kind: 'functional' | 'cinematic', contents: string): Promise<void> {
        if (!Number.isSafeInteger(uid) || uid <= 0) throw Error('Некорректный агрегат')
        const rows = await diezApi.request(
            {iface: apiIfaces.unitPicture, method: apiMethods.getList, where: `uid = ${uid}`},
            (data) => z.array(row).parse(data),
        )
        const matches = rows.filter((item) => Number(item.uid) === uid && item.kind === kind)
        if (matches.length > 1) throw Error('Найдено несколько записей изображения одного типа')
        if (!matches.length && !contents) return
        const deleted_at = contents ? null : new Date().toISOString()
        await diezApi.request(
            {
                iface: apiIfaces.unitPicture,
                method: matches.length ? apiMethods.update : apiMethods.create,
                data: {uid, kind, contents, deleted_at},
            },
            (data) => {
                const saved = row.parse(data)
                if (Number(saved.uid) !== uid || saved.kind !== kind)
                    throw Error('Неверный ответ записи изображения')
            },
        )
    },
    /** Загружает изображения агрегата. */
    async load(uid: number): Promise<{functional: string; cinematic: string}> {
        if (!Number.isSafeInteger(uid) || uid <= 0) throw Error('Некорректный агрегат')
        return diezApi.request(
            {
                iface: apiIfaces.unitPicture,
                method: apiMethods.getList,
                data: {compactImages: true},
                where: `uid = ${uid}`,
            },
            (data) => {
                const images = {functional: '', cinematic: ''}
                const seen = new Set<string>()
                for (const item of z.array(row).parse(data)) {
                    if (
                        Number(item.uid) !== uid ||
                        item.deleted_at ||
                        (item.kind !== 'functional' && item.kind !== 'cinematic')
                    )
                        continue
                    if (seen.has(item.kind))
                        throw Error('Найдено несколько изображений одного типа')
                    seen.add(item.kind)
                    images[item.kind] =
                        typeof item.contents === 'string'
                            ? item.contents
                            : item.contents
                              ? decodeContents(item.contents.data)
                              : ''
                }
                return images
            },
        )
    },
}

/** Общий запрос изображений схемы для диагноза и редактора агрегата. */
export function schemeImagesQuery(uid: number) {
    return {
        queryKey: queryKeys.equipment.schemeImages(uid),
        queryFn: () => schemeImagesApi.load(uid),
        staleTime: 60_000,
    }
}
