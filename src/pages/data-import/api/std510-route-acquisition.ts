import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {config} from '@/shared/config'
import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

const targetSchema = z.object({
    uid: positiveIdSchema,
    measureRouteId: positiveIdSchema,
    hubUid: z.string().min(1),
})
const sha = z.string().regex(/^[\da-f]{64}$/i)
const count = z.int().nonnegative()
const previewSchema = z.object({
    captureSha256: sha,
    targetSemanticSha256: sha,
    expectedSignalCount: count,
    expectedScalarCount: count,
    configuredAcquisitionComplete: z.boolean(),
    partialNativeAcquisition: z.boolean().optional().catch(undefined),
})
const reportSchema = z.object({
    deviceType: z.literal('STD510').optional(),
    isSuccess: z.boolean(),
    canPersist: z.boolean().optional(),
    writePerformed: z.boolean().optional(),
    deviceReport: z.unknown(),
})
const savedSchema = previewSchema.extend({
    acceptanceComplete: z.literal(true),
    vectorReadback: z.object({exactCount: count}),
    scalarReadback: z.object({exactCount: count}),
    exactMirror27Count: count,
    databaseWritePerformed: z.boolean().optional(),
})

type Target = z.infer<typeof targetSchema>
type Snapshot = z.infer<typeof previewSchema> & {target: Target; canSave: boolean}

function routeRequest(target: Target, options: object, isCurrent: () => boolean) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.portableDeviceRouteAcquisitionRequest,
            data: {...target, expectedDeviceType: 'STD510', ...options},
        },
        (data) => parseSchema(reportSchema, data),
        {timeoutMs: config.dataImport.acquisitionTimeoutMs, isCurrent},
    )
}

/** Читает снимок выбранного маршрута и сохраняет его после отдельного подтверждения. */
export const std510RouteAcquisition = {
    async preview(input: Target, isCurrent: () => boolean): Promise<Snapshot | null> {
        const target = parseSchema(targetSchema, input)
        const report = await routeRequest(target, {persist: false}, isCurrent)
        if (report.writePerformed === true) throw new Error('Сервер сообщил о неожиданной записи')
        if (!report.isSuccess) return null
        const snapshot = parseSchema(previewSchema, report.deviceReport)
        return {
            ...snapshot,
            target,
            canSave:
                report.canPersist === true &&
                snapshot.configuredAcquisitionComplete &&
                snapshot.expectedSignalCount + snapshot.expectedScalarCount > 0,
        }
    },
    async save(snapshot: Snapshot, isCurrent: () => boolean) {
        if (!snapshot.canSave) return 'unconfirmed'
        const report = await routeRequest(
            snapshot.target,
            {
                persist: true,
                expectedCaptureSha256: snapshot.captureSha256,
                expectedTargetSemanticSha256: snapshot.targetSemanticSha256,
            },
            isCurrent,
        )
        const parsed = savedSchema.safeParse(report.deviceReport)
        if (!report.isSuccess || !parsed.success) return 'unconfirmed'
        const result = parsed.data
        if (
            !result.configuredAcquisitionComplete ||
            result.captureSha256.toUpperCase() !== snapshot.captureSha256.toUpperCase() ||
            result.targetSemanticSha256.toUpperCase() !==
                snapshot.targetSemanticSha256.toUpperCase() ||
            result.expectedSignalCount !== snapshot.expectedSignalCount ||
            result.expectedScalarCount !== snapshot.expectedScalarCount ||
            result.vectorReadback.exactCount !== snapshot.expectedSignalCount ||
            result.scalarReadback.exactCount !== snapshot.expectedScalarCount ||
            result.exactMirror27Count !==
                snapshot.expectedSignalCount + snapshot.expectedScalarCount
        )
            return 'unconfirmed'
        const written = result.databaseWritePerformed ?? report.writePerformed
        return written === true ? 'saved' : written === false ? 'existing' : 'unconfirmed'
    },
}
