import {z} from 'zod'

import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    RequestContextChangedError,
} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {JsonObject, MeasureRoute} from '../model/types'
import {fingerprint} from '../utils/utils'
import {parseRoutes} from './parsers'
import {routeIdSchema, routeObjectSchema} from './schemas'

const target = z.union([z.literal(16), z.literal(18), z.literal(21), z.literal(22)])
const sha = z.string().regex(/^[A-F0-9]{64}$/)
const previewSchema = z.object({
    success: z.literal(true),
    stage: z.literal('route48-g3-source-preview'),
    readOnly: z.literal(true),
    uid: routeIdSchema,
    measureRouteId: routeIdSchema,
    targetDeviceTypeCode: target,
    sourceState: z.enum(['Empty', 'Already', 'Undefined', 'ForeignDefined']),
    sourceItemCount: z.int().nonnegative(),
    plannedItemCount: z.int().nonnegative(),
    removedItemIds: z.array(routeIdSchema),
    removedHeaderFields: z.array(z.string()),
    changedItems: z
        .array(z.object({id: routeIdSchema, changedFields: z.array(z.string())}))
        .default([]),
    warnings: z.array(z.string()).default([]),
    sourceSemanticSha256: sha,
    planSemanticSha256: sha,
    plannedMeasureRoute: routeObjectSchema,
    deviceIoStarted: z.literal(false),
    nativeSourceArchivingRequired: z.boolean().optional(),
})

export type RouteConversionPlan = z.infer<typeof previewSchema>
export type RouteConversionTarget = z.infer<typeof target>

/** Требует свежего предпросмотра после изменения исходного определения. */
export class RouteConversionStaleError extends Error {}

/** Запрещает повторную запись до независимой сверки результата. */
export class RouteConversionUncertainError extends Error {
    constructor(options?: ErrorOptions) {
        super(
            'Результат пересчёта не подтверждён. Проверьте сохранение перед повторной записью.',
            options,
        )
    }
}

function projected(route: JsonObject) {
    const items = route.items
    if (!Array.isArray(items)) throw new Error('Получен маршрут без функций.')
    return {
        id: route.id,
        uid: route.uid,
        routeTypeId: route.routeTypeId,
        name: route.name,
        targetDeviceTypeCode: route.targetDeviceTypeCode ?? null,
        deviceSnapshot: route.deviceSnapshot ?? null,
        std3300Editor: route.std3300Editor ?? null,
        items: items.map((value) => {
            if (!value || typeof value !== 'object' || Array.isArray(value))
                throw new Error('Не удалось прочитать настройки функции.')
            return {
                id: value.id,
                tagAddr: value.tagAddr,
                enabled: value.enabled !== false,
                sortOrder: value.sortOrder,
                deviceId: value.deviceId ?? null,
                devicePath: value.devicePath ?? null,
                measurementConfig: value.measurementConfig,
            }
        }),
    }
}

function knownRefusal(error: unknown): Error | null {
    if (error instanceof RequestContextChangedError) return error
    if (!(error instanceof ApiResponseError)) return null
    const code = error.message.match(/\b(ROUTE48_G3B?_[A-Z0-9_]+)\b/u)?.[1]
    const options = {cause: error}
    switch (code) {
        case 'ROUTE48_G3_SOURCE_ROUTE_NOT_FOUND':
        case 'ROUTE48_G3_UNIT_NOT_FOUND':
        case 'ROUTE48_G3B_PREVIEW_STALE':
        case 'ROUTE48_G3B_STALE_SOURCE_SHA':
        case 'ROUTE48_G3B_STALE_PLAN_SHA':
        case 'ROUTE48_G3B_SOURCE_ROUTE_NOT_FOUND':
        case 'ROUTE48_G3B_SOURCE_ROUTE_DRIFT':
        case 'ROUTE48_G3B_PLAN_PAYLOAD_DRIFT':
        case 'ROUTE48_G3B_WRITER_IDENTITY_MISMATCH':
        case 'ROUTE48_G3B_UNIT_NOT_FOUND':
            return new RouteConversionStaleError(
                'Сохранённая версия маршрута изменилась. Повторите предпросмотр.',
                options,
            )
        case 'ROUTE48_G3B_DEVICE_SNAPSHOT_NEEDS_SOURCE_PROVEN_MIGRATION':
        case 'ROUTE48_G3B_PRESERVED_DEVICE_SNAPSHOT_NEEDS_NATIVE_PROVENANCE_MIGRATION':
            return new Error('Пересчёт маршрута с приборным снимком пока недоступен.', options)
        case 'ROUTE48_G3B_EMPTY_PLAN':
        case 'ROUTE48_G3B_NO_NONEMPTY_CONVERSION_TO_APPLY':
            return new Error(
                'После пересчёта маршрут останется без функций. Такой результат сохранить нельзя.',
                options,
            )
        case 'ROUTE48_G3_DB_UNAVAILABLE':
        case 'ROUTE48_G3B_DB_UNAVAILABLE':
            return new Error('Данные временно недоступны.', options)
        case 'ROUTE48_G3_TARGET_CODE_REQUIRED':
        case 'ROUTE48_G3_TARGET_NOT_SOURCE_PROVEN':
            return new Error('Пересчёт для выбранного прибора недоступен.', options)
        case 'ROUTE48_G3B_FOREIGN_DEVICE_CONFIRMATION_REQUIRED':
            return new Error('Подтвердите пересчёт маршрута под другой прибор.', options)
        case 'ROUTE48_G3_UID_ROUTE_REQUIRED':
        case 'ROUTE48_G3B_UID_ROUTE_REQUIRED':
        case 'ROUTE48_G3B_EXPLICIT_PREVIEW_SHA_REQUIRED':
            return new Error('Повторите предпросмотр пересчёта маршрута.', options)
    }
    if (
        /Нельзя удалить measure_route_item #\d+: он используется диагностическим маршрутом\./u.test(
            error.message,
        )
    )
        return new Error('Функция используется в расчётном маршруте. Пересчёт отменён.', options)
    return null
}

/** Выполняет предпросмотр, подтверждённую конвертацию и независимую сверку без повторной записи. */
export const routeConversionRepository = {
    async preview(
        route: Pick<MeasureRoute, 'uid' | 'id' | 'routeTypeId'>,
        targetDeviceTypeCode: RouteConversionTarget,
        isCurrent?: () => boolean,
    ) {
        try {
            const plan = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.previewMeasureRouteDeviceConversion,
                    data: {uid: route.uid, measureRouteId: route.id, targetDeviceTypeCode},
                },
                (data) =>
                    parseSchema(
                        previewSchema,
                        data,
                        'Не удалось подготовить предпросмотр пересчёта.',
                    ),
                {isCurrent},
            )
            if (
                plan.uid !== route.uid ||
                plan.measureRouteId !== route.id ||
                plan.targetDeviceTypeCode !== targetDeviceTypeCode ||
                plan.plannedMeasureRoute.id !== route.id ||
                plan.plannedMeasureRoute.uid !== route.uid ||
                plan.plannedMeasureRoute.routeTypeId !== route.routeTypeId ||
                plan.plannedMeasureRoute.targetDeviceTypeCode !== targetDeviceTypeCode ||
                !Array.isArray(plan.plannedMeasureRoute.items) ||
                plan.plannedMeasureRoute.items.length !== plan.plannedItemCount
            )
                throw new Error('Предпросмотр относится к другому маршруту.')
            if (plan.sourceState === 'Empty' || !plan.plannedItemCount)
                throw new Error(
                    'После пересчёта маршрут останется без функций. Такой результат сохранить нельзя.',
                )
            if (plan.sourceState === 'Already')
                throw new Error(
                    'Функции уже соответствуют выбранному прибору. Изменение заголовка маршрута недоступно.',
                )
            if (
                plan.plannedMeasureRoute.deviceSnapshot ||
                (plan.removedHeaderFields.includes('deviceSnapshot') &&
                    !plan.nativeSourceArchivingRequired)
            )
                throw new Error('Пересчёт маршрута с приборным снимком пока недоступен.')
            return plan
        } catch (error) {
            const refusal = knownRefusal(error)
            if (refusal) throw refusal
            if (error instanceof ApiResponseError)
                throw new Error(
                    'Не удалось подготовить пересчёт. Проверьте параметры функций маршрута.',
                    {
                        cause: error,
                    },
                )
            throw error
        }
    },
    async reconcile(plan: RouteConversionPlan, isCurrent?: () => boolean) {
        try {
            const raw = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.getMeasureRoutes,
                    data: {uid: plan.uid, ids: [plan.measureRouteId]},
                },
                (data) => parseSchema(z.tuple([routeObjectSchema]), data)[0],
                {isCurrent},
            )
            if (fingerprint(projected(raw)) !== fingerprint(projected(plan.plannedMeasureRoute)))
                throw new Error('Сохранённый маршрут отличается от предпросмотра.')
            // Обычное чтение подтверждает снятие привязок. В кэш редактора
            // возвращаем ту же версию 5, что и при повторном открытии маршрута.
            const shown = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.getMeasureRoutes,
                    data: {uid: plan.uid, ids: [plan.measureRouteId], routeContractVersion: 5},
                },
                (data) => parseSchema(z.tuple([routeObjectSchema]), data)[0],
                {isCurrent},
            )
            const [saved] = parseRoutes([shown], plan.uid)
            if (
                !saved ||
                fingerprint(projected({...shown, std3300Editor: raw.std3300Editor ?? null})) !==
                    fingerprint(projected(raw)) ||
                (plan.targetDeviceTypeCode === 18 &&
                    fingerprint(saved.raw.deviceExtension?.config) !==
                        fingerprint(raw.std3300Editor))
            )
                throw new Error('В редакторе получены другие настройки маршрута.')
            return saved
        } catch (error) {
            throw new RouteConversionUncertainError({cause: error})
        }
    },
    async apply(
        plan: RouteConversionPlan,
        confirmForeignDeviceConversion: boolean,
        isCurrent = () => true,
    ) {
        if (!isCurrent()) throw new RequestContextChangedError()
        if (plan.sourceState === 'ForeignDefined' && !confirmForeignDeviceConversion)
            throw new Error('Подтвердите пересчёт маршрута под другой прибор.')
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.applyMeasureRouteDeviceConversion,
                    data: {
                        uid: plan.uid,
                        measureRouteId: plan.measureRouteId,
                        targetDeviceTypeCode: plan.targetDeviceTypeCode,
                        expectedSourceSemanticSha256: plan.sourceSemanticSha256,
                        expectedPlanSemanticSha256: plan.planSemanticSha256,
                        confirmForeignDeviceConversion,
                    },
                },
                (data) => parseSchema(routeObjectSchema, data),
                {isCurrent},
            )
        } catch (error) {
            const refusal = knownRefusal(error)
            if (refusal) throw refusal
            // APPLY читает маршрут после транзакции и может вернуть ошибку уже после записи.
        }
        return routeConversionRepository.reconcile(plan, isCurrent)
    },
}
