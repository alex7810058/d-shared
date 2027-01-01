import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi, parseApiResponse, receiveReport} from '@/shared/api'

/** Проверяет подтверждение и PDF для версии списка, которую оператор видит на экране. */
export async function listPdf(
    method: typeof apiMethods.prepareInspectionOrder | typeof apiMethods.prepareRepairList,
    params: {placementId: number},
    revision: string,
    signal: AbortSignal,
) {
    const value = await receiveReport(signal, async (topic) => {
        await diezApi.request(
            {
                iface: apiIfaces.report,
                method,
                data: {...params, revision, topic},
            },
            (data) =>
                z
                    .object({
                        accepted: z.literal(true),
                        topic: z.literal(topic),
                        revision: z.literal(revision),
                    })
                    .parse(data),
        )
    })
    const file = z
        .object({
            revision: z.literal(revision),
            fileName: z.string().regex(/^[\w.-]+\.pdf$/i),
            byteLength: z.int().positive(),
            dataBase64: z.string(),
        })
        .parse(parseApiResponse(value))
    const bytes = atob(file.dataBase64)
    if (!bytes.startsWith('%PDF-') || bytes.length !== file.byteLength)
        throw Error('Не удалось открыть PDF')
    return {
        name: file.fileName,
        blob: new Blob([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], {type: 'application/pdf'}),
    }
}
