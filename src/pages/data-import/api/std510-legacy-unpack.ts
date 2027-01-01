import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema} from '@/shared/lib/validation'

import {
    std510ImportRecordSchema,
    std510ImportReportSchema,
    std510RecordAddressSchema,
} from './std510-interactive-import'

const legacyUnpackReport = std510ImportReportSchema.extend({
    recordScope: z.literal('all'),
    status: z.enum([
        'NOT_STARTED',
        'AWAITING_RECORD',
        'AWAITING_REPLACEMENT',
        'COMPLETED',
        'CANCELLED',
        'NO_MEASUREMENTS',
        'NO_DECODABLE_MEASUREMENTS',
    ]),
    revision: z.int().nonnegative(),
    currentRecord: std510ImportRecordSchema.nullable(),
    currentRecordIndex: z.int().nonnegative().nullable(),
    date: z.string().nullable(),
    replacement: z
        .object({
            kind: z.enum(['aggregate', 'record']),
            unitId: z.string(),
            date: z.string(),
            measurementCount: z.int().positive(),
            canReplace: z.boolean(),
            reopened: z.boolean().optional(),
        })
        .nullable(),
    savedCount: z.int().nonnegative(),
    skippedCount: z.int().nonnegative().default(0),
})

export type Std510RecordAddress = z.infer<typeof std510RecordAddressSchema>
export type Std510LegacyUnpackReport = z.infer<typeof legacyUnpackReport>
export type Std510LegacyStep =
    | {action: 'edit'; target: Std510RecordAddress}
    | {action: 'unpack' | 'skip' | 'skipName' | 'replace' | 'keep' | 'cancel'}
export type Std510LegacyUnpackInput = {hubUid: string; snapshotSha256: string} & (
    | {action: 'start'; stepByStep: boolean; automatic?: true; requestId: string}
    | {action: 'view'; offset: number; limit: number}
    | (Std510LegacyStep & {revision: number; requestId: string})
)

/** Выполняет команду распаковки для одного снимка СТД-510. */
export function std510LegacyUnpack(input: Std510LegacyUnpackInput) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.portableModelSourceLegacyUnpackRequest,
            data: {deviceType: 'STD510', ...input},
        },
        (data) => {
            const report = parseSchema(legacyUnpackReport, data)
            if (
                report.hubUid.toLowerCase() !== input.hubUid.toLowerCase() ||
                report.snapshotSha256.toLowerCase() !== input.snapshotSha256.toLowerCase() ||
                (input.action === 'view' && report.offset !== input.offset)
            )
                throw new Error('Ответ относится к другому снимку или странице')
            return report
        },
        {timeoutMs: config.dataImport.operatorTimeoutMs},
    )
}
