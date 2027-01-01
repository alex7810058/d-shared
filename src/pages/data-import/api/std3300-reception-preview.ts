import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

const pageSize = 256

export const std3300ReceptionPreviewRefSchema = z.object({
    token: z.uuid(),
    recordCount: z.int().positive(),
})

const recordSchema = z.object({
    sourceUnitId: z.string(),
    pointNo: z.int(),
    acsType: z.int(),
    acsMode: z.int(),
    direction: z.int(),
    units: z.int(),
    scale: z.int(),
    input: z.int(),
    size: z.int(),
    upperFreq: z.int(),
    filterFreq: z.number().nullable(),
    numAvg: z.int(),
    gainCode: z.int(),
    deviceCivilTime: z.iso.datetime({local: true}).optional(),
})

const pageSchema = std3300ReceptionPreviewRefSchema.extend({
    offset: z.int().nonnegative(),
    records: z.array(recordSchema).max(pageSize),
})

export type Std3300ReceptionPreviewRecord = z.infer<typeof recordSchema>
export type Std3300ReceptionPreviewEntry = {
    number: number
    record: Std3300ReceptionPreviewRecord
}
export type Std3300ReceptionPreviewCapture = {
    incomplete: boolean
    references: z.infer<typeof std3300ReceptionPreviewRefSchema>[]
} & (
    | {deviceKey: string; hubUid?: string; fileBatchId?: never}
    | {deviceKey?: never; hubUid?: never; fileBatchId: string}
)

/** Читает параметры записей из снимка указанного приёма. */
export async function readStd3300ReceptionPreview(
    capture: Std3300ReceptionPreviewCapture,
    isCurrent: () => boolean,
) {
    const records: Std3300ReceptionPreviewEntry[] = []
    let warning: string | undefined
    let previousCount = 0
    for (const {token, recordCount} of capture.references) {
        try {
            for (let offset = 0; offset < recordCount; offset += pageSize) {
                if (!isCurrent()) return
                const page = await diezApi.request(
                    {
                        iface: apiIfaces.hub,
                        method: apiMethods.std3300ReceptionPreviewPageRequest,
                        data:
                            capture.fileBatchId !== undefined
                                ? {batchId: capture.fileBatchId, offset}
                                : {
                                      deviceKey: capture.deviceKey,
                                      token,
                                      offset,
                                      ...(capture.hubUid ? {hubUid: capture.hubUid} : {}),
                                  },
                    },
                    (data) => parseSchema(pageSchema, data),
                    {isCurrent},
                )
                if (
                    page.token !== token ||
                    page.offset !== offset ||
                    page.recordCount !== recordCount ||
                    page.records.length !== Math.min(pageSize, recordCount - offset)
                )
                    throw new Error('Ответ не соответствует принятым записям СТД-3300.')
                records.push(
                    ...page.records.map((record, index) => ({
                        number: previousCount + offset + index + 1,
                        record,
                    })),
                )
            }
        } catch (error) {
            if (!isCurrent()) return
            warning ??= error instanceof Error ? error.message : 'Не удалось прочитать список.'
        }
        previousCount += recordCount
    }
    if (warning && !records.length) throw new Error(warning)
    return {records, warning}
}
