import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

import {std3300ReceptionPacketSchema} from './std3300-reception-packet'
import {std3300ReceptionPreviewRefSchema} from './std3300-reception-preview'

export type Std3300DeviceReceptionInput = {
    deviceKey: string
    routeGuards: {sourceRouteNumber: number; routeInfoSemanticSha256: string}[]
    persist: boolean
    loadParameters: boolean
    stage?: true
    replaceArchive?: true
}

const receptionSchema = z.object({
    deviceType: z.literal('STD3300'),
    deviceKey: z.string(),
    hubUid: z.string().min(1).optional(),
    previewIncomplete: z.literal(true).optional(),
    packet: std3300ReceptionPacketSchema.optional(),
    persistRequested: z.boolean(),
    results: z.array(
        z.object({
            sourceRouteNumbers: z.array(z.int()).min(1),
            state: z.enum(['saved', 'existing', 'read', 'empty', 'partial', 'error']),
            measuredPointCount: z.int().nonnegative(),
            writePerformed: z.boolean(),
            blockReasons: z.array(z.string()),
            preview: std3300ReceptionPreviewRefSchema.optional(),
            points: z
                .array(
                    z.object({
                        sourcePointNumber: z.int().nonnegative(),
                        uid: z.int().positive().nullable().optional(),
                        measureRouteId: z.int().positive().nullable().optional(),
                        routeItemId: z.int().positive().nullable().optional(),
                        state: z.string(),
                    }),
                )
                .default([]),
        }),
    ),
})

export type Std3300DeviceReceptionReport = z.infer<typeof receptionSchema>

/** Принимает выбранные задания по номерам и контрольным суммам из списка прибора. */
export async function acquireStd3300DeviceRoutes(input: Std3300DeviceReceptionInput) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.std3300DeviceReceptionRequest,
            data: input,
        },
        (data) => {
            const report = parseSchema(receptionSchema, data)
            if (report.deviceKey !== input.deviceKey || report.persistRequested !== input.persist)
                throw new Error('Ответ не соответствует операции приёма СТД-3300.')
            const remaining = new Set(
                input.routeGuards.map(({sourceRouteNumber}) => sourceRouteNumber),
            )
            for (const result of report.results) {
                for (const number of result.sourceRouteNumbers) {
                    if (!remaining.delete(number))
                        throw new Error('В отчёте приёма указаны другие задания СТД-3300.')
                }
            }
            if (remaining.size)
                report.results.push({
                    sourceRouteNumbers: [...remaining],
                    state: 'error',
                    measuredPointCount: 0,
                    writePerformed: false,
                    blockReasons: ['Для части выбранных заданий прибор не вернул результат.'],
                    points: [],
                })
            return report
        },
        {timeoutMs: config.dataImport.std3300DeviceReceptionTimeoutMs},
    )
}
