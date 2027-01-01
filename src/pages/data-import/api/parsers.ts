import {z} from 'zod'

import {routeItemIdentitySchema, routeReadHeaderSchema} from '@/entities/route'
import {identifyAnalyzerFamily} from '@/features/active-analyzer'
import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

import type {
    AcquisitionTarget,
    ImportCapabilities,
    ImportRoute,
    ImportRouteType,
    ReceptionReport,
    RouteBinding,
    Std3300ReceptionReport,
    Std3300ReceptionTarget,
    SupportedFamily,
} from '../model/types'
import {requirePositiveId} from '../utils/utils'
import {importCapabilitiesSchema, routeBindingSchema, receptionResponseSchema} from './schemas'

const savedDeviceSchema = z.object({
    deviceType: z.string().trim().nullish().catch(null),
    deviceTypeName: z.string().trim().nullish().catch(null),
})
const optionalSavedDevice = savedDeviceSchema.nullish().catch(null)
const measurementDeviceSchema = savedDeviceSchema
    .extend({
        standard: optionalSavedDevice,
        special: optionalSavedDevice,
        rms: optionalSavedDevice,
    })
    .nullish()
    .catch(null)

function savedDeviceLabel(value: z.infer<typeof optionalSavedDevice>): string[] {
    const family = identifyAnalyzerFamily(value?.deviceType ?? '')
    if (family === 'STD500') return ['СТД-500']
    if (family === 'STD3300') return ['СТД-3300']
    const label = value?.deviceTypeName || value?.deviceType
    return label ? [label] : []
}

/** Проверяет минимальную проекцию маршрутов v5 и принадлежность агрегату. */
export function parseRoutes(data: unknown, uid: number, fallbackName?: string): ImportRoute[] {
    const error = 'Маршрут не соответствует выбранному агрегату или версии контракта'
    const schema = z
        .array(
            routeReadHeaderSchema
                .pick({
                    id: true,
                    uid: true,
                    name: true,
                    routeTypeId: true,
                    routeContractVersion: true,
                })
                .extend({
                    routeContractVersion: z.literal(5, {error}),
                    uid: z.literal(uid, {error}),
                    name: z.string().nullish(),
                    deviceSnapshot: optionalSavedDevice,
                    items: z.array(
                        routeItemIdentitySchema.extend({
                            measurementConfig: measurementDeviceSchema,
                        }),
                    ),
                }),
        )
        .refine((values) => new Set(values.map((value) => value.id)).size === values.length, {
            error: 'Идентификаторы повторяются',
        })
    return parseSchema(schema, data).map((row) => {
        const deviceLabels = [
            ...new Set(
                row.items.flatMap(({measurementConfig: config}) =>
                    [config, config?.standard, config?.special, config?.rms].flatMap(
                        savedDeviceLabel,
                    ),
                ),
            ),
        ]
        const devices = deviceLabels.length ? deviceLabels : savedDeviceLabel(row.deviceSnapshot)
        return {
            id: requirePositiveId(row.id),
            uid,
            name: row.name?.trim() || fallbackName || 'Маршрут №' + String(row.id),
            ...(row.routeTypeId !== undefined ? {routeTypeId: row.routeTypeId} : {}),
            functionCount: row.items.length,
            ...(devices.length ? {deviceLabels: devices} : {}),
        }
    })
}

/** Читает названия из действующих каталогов маршрутов, исключая удалённые записи. */
export function parseImportRouteTypes(ids: ReadonlySet<number>, items: unknown): ImportRouteType[] {
    const itemSchema = z.object({
        id: positiveIdSchema,
        catalog_id: positiveIdSchema,
        name: z.unknown().optional(),
        deleted_at: z.unknown().optional(),
    })
    return parseSchema(z.array(itemSchema), items)
        .filter((row) => ids.has(row.catalog_id) && !row.deleted_at)
        .map(({id, name}) => ({id, name: parseSchema(z.string().trim().min(1), name)}))
}

/** Проверяет поддерживаемую версию возможностей без доверия серверной карте имён методов. */
export function parseCapabilities(data: unknown, family: SupportedFamily): ImportCapabilities {
    const schema = importCapabilitiesSchema.extend({
        frontendApiContractVersion: z.literal(family === 'STD500' ? 1 : 2, {
            error: 'Эта версия обмена с прибором не поддерживается',
        }),
    })
    const row = parseSchema(schema, data)
    return {
        acquisition: row.measureRouteAcquisitionSupported,
        bindings: row.routeBindingReadSupported,
    }
}

/** Проверяет привязки маршрутов к точному прибору и выбранному агрегату. */
export function parseBindings(data: unknown, deviceKey: string, uid: number): RouteBinding[] {
    const error = 'Привязка относится к другому прибору или агрегату'
    const schema = routeBindingSchema.extend({
        deviceKey: z.literal(deviceKey, {error}),
        uid: z.literal(uid, {error}),
    })
    return parseSchema(z.array(schema), data).map((row) => ({
        routeId: row.measureRouteId,
        uid: row.uid,
        deviceKey: row.deviceKey,
    }))
}

/** Проверяет предметный отчёт приёма; успешный RPC сам по себе не означает получение данных. */
export function parseReceptionReport(data: unknown, target: AcquisitionTarget): ReceptionReport {
    const deviceError = 'Ответ получен для другого прибора'
    const routeError = 'Ответ получен для другого агрегата или маршрута'
    const schema = receptionResponseSchema.extend({
        deviceKey: z.literal(target.deviceKey, {error: deviceError}),
        deviceType: z.literal(target.family, {error: deviceError}),
        uid: z.literal(target.uid, {error: routeError}),
        measureRouteId: z.literal(target.routeId, {error: routeError}),
    })
    const row = parseSchema(schema, data)
    if (row.persistRequested || row.writePerformed)
        throw new Error('При чтении произошла незапланированная запись')
    const device = row.deviceReport
    if (device)
        parseSchema(
            z.object({
                uid: z.literal(target.uid).optional(),
                measureRouteId: z.literal(target.routeId).optional(),
            }),
            device,
            'Вложенный отчёт получен для другого агрегата или маршрута',
        )
    return summarizeReception(row)
}

/** Проверяет ответ приёма с записью для выбранной пары агрегата и маршрута СТД-3300. */
export function parseStd3300ReceptionReport(
    data: unknown,
    target: Std3300ReceptionTarget,
): Std3300ReceptionReport {
    const routeError = 'Ответ получен для другого агрегата или маршрута'
    const schema = receptionResponseSchema.extend({
        deviceType: z.literal('STD3300'),
        deviceKey: z.literal(target.deviceKey),
        uid: z
            .literal([target.uid, String(target.uid)], {error: routeError})
            .transform(() => target.uid),
        measureRouteId: z
            .literal([target.routeId, String(target.routeId)], {error: routeError})
            .transform(() => target.routeId),
        persistRequested: z.literal(true),
        canPersist: z.boolean(),
    })
    const row = parseSchema(schema, data)
    if (row.deviceReport)
        parseSchema(
            z.object({
                uid: z.literal(target.uid),
                measureRouteId: z.literal(target.routeId),
                deviceWriteCommandsSent: z.literal(false),
            }),
            row.deviceReport,
        )
    const report = summarizeReception(row)
    if (
        report.success &&
        (report.noMeasuredData
            ? report.measuredPointCount !== 0 || row.writePerformed
            : report.measuredPointCount === 0)
    )
        throw new Error('Отчёт СТД-3300 противоречит количеству полученных измерений')
    return {
        ...report,
        success: report.success && (report.noMeasuredData || row.canPersist),
        writePerformed: row.writePerformed,
    }
}

function summarizeReception(row: z.infer<typeof receptionResponseSchema>): ReceptionReport {
    const device = row.deviceReport
    return {
        success: row.isSuccess && device?.isSuccess === true,
        noMeasuredData: device?.noMeasuredData ?? false,
        measuredPointCount: device?.measuredPointCount ?? null,
        blockReasons: [...row.blockReasons, ...(device?.blockReasons ?? [])],
        points: (device?.points ?? []).map((point) => ({
            number: point.sourcePointNumber,
            routeItemId: point.routeItemId,
            state: point.state,
        })),
    }
}
