import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

const snapshotSchema = z
    .object({
        isSuccess: z.literal(true),
        blockReasons: z.array(z.string()).default([]),
        deviceReport: z
            .object({
                readOnly: z.literal(true),
                persistencePerformed: z.literal(false),
                hasMeasurementPayload: z.boolean(),
                snapshotSha256: z.string().regex(/^[a-fA-F0-9]{64}$/),
                routedDataReplies: z.int().nonnegative(),
                unroutedDataReplies: z.int().nonnegative(),
                routedAttempts: z.array(z.unknown()),
                unroutedAttempts: z.array(z.unknown()),
                route0Name: z.string().nullish(),
            })
            .passthrough(),
    })
    .passthrough()

/** Проверяет ответ и сохраняет исходное содержимое снимка. */
export function parseStd500Snapshot(data: unknown) {
    const outcome = z
        .object({isSuccess: z.boolean(), blockReasons: z.array(z.string()).optional()})
        .safeParse(data)
    if (outcome.success && !outcome.data.isSuccess)
        throw new Error(outcome.data.blockReasons?.join('; ') || 'Чтение не подтверждено')
    return parseSchema(snapshotSchema, data)
}

/** Считывает физический снимок подключённого СТД-500. */
export function acquireStd500Snapshot() {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.portableDeviceAcquisitionRequest,
            data: {
                deviceType: 'STD500',
                persist: false,
                deviceRequest: {mode: 'physical-measurement-snapshot-readonly-v1'},
            },
        },
        parseStd500Snapshot,
        {timeoutMs: config.dataImport.operatorTimeoutMs},
    )
}
