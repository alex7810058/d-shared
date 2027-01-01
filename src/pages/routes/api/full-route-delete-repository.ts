import {z} from 'zod'

import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    RequestContextChangedError,
} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {routeIdSchema, routeObjectSchema, routeTextSchema} from './schemas'

const target = z.object({uid: routeIdSchema, measureRouteId: routeIdSchema})
const sha = z.string().regex(/^[A-F0-9a-f]{64}$/u)
const ids = z.array(routeIdSchema).refine((values) => new Set(values).size === values.length)
const metadata = target.extend({
    success: z.literal(true),
    stage: z.literal('route48-full-measure-route-delete-v1'),
    sourceSemanticSha256: sha,
    deviceCommandsSent: z.tuple([]),
    deviceIoStarted: z.literal(false),
})
const previewSchema = metadata.extend({
    phase: z.literal('preview'),
    readOnly: z.literal(true),
    routeName: routeTextSchema,
    routeTypeId: routeIdSchema,
    targetDeviceTypeCode: z.int().nullable(),
    itemCount: z.int().nonnegative(),
    itemIds: ids,
    bindingCount: z.int().nonnegative(),
    diagnosisRouteReferences: ids,
    diagnosisRouteItemReferences: ids,
    canDelete: z.boolean(),
    deletionMode: z.enum(['physical-delete', 'logical-tombstone-preserve-history']).optional(),
    historicalReferencesPreserved: z.boolean().optional(),
    databaseWriteCommandsSent: z.tuple([]),
})
const appliedSchema = metadata.extend({
    phase: z.literal('apply-readback'),
    deletedRouteId: routeIdSchema,
    routeDeleted: z.literal(true),
    measureRoutesDeleted: z.literal(1),
    measureRouteItemsDeleted: z.int().nonnegative(),
    measureRouteDeviceBindingsDeleted: z.int().nonnegative(),
    apiWriteReturned: z.literal(true),
    exactReadback: z.literal(true),
    deletionMode: z.enum(['physical-delete', 'logical-tombstone-preserve-history']).optional(),
    routeSoftDeleted: z.boolean().optional(),
    historicalMeasureRouteItemsPreserved: z.int().nonnegative().optional(),
    diagnosisRouteReferencesPreserved: z.int().nonnegative().optional(),
    diagnosisRouteItemReferencesPreserved: z.int().nonnegative().optional(),
    databaseWriteCommandsSent: z.tuple([
        z.enum(['deleteMeasureRoute', 'tombstoneMeasureRoutePreservingDiagnosis']),
    ]),
    automaticRetryAllowed: z.literal(false),
    automaticResendAllowed: z.literal(false),
})

export type FullRouteDeletePlan = z.infer<typeof previewSchema>

/** Маршрут или его диагностические связи изменились после получения состава удаления. */
export class FullRouteDeleteStaleError extends Error {}

/** База могла выполнить удаление, но результат ещё требует отдельного чтения. */
export class FullRouteDeleteUncertainError extends Error {
    constructor(options?: ErrorOptions) {
        super('Результат удаления неизвестен. Проверьте состояние маршрута чтением.', options)
    }
}

function handleKnownRejection(error: unknown) {
    if (error instanceof RequestContextChangedError) throw error
    if (!(error instanceof ApiResponseError)) return
    const code = error.message.match(/ROUTE48_DELETE_([A-Z0-9_]+)\b/u)?.[1]
    switch (code) {
        case 'ROUTE_NOT_FOUND':
            throw new FullRouteDeleteStaleError('Выбранный маршрут больше не найден.', {
                cause: error,
            })
        case 'PREVIEW_STALE':
        case 'REFERENCED_BY_DIAGNOSIS':
            throw new FullRouteDeleteStaleError(
                'Маршрут или его диагностические связи изменились. Повторите предпросмотр удаления.',
                {cause: error},
            )
        case 'DB_UNAVAILABLE':
            throw new Error('Не удалось удалить маршрут. Попробуйте позже.', {cause: error})
        case 'CONFIRMATION_REQUIRED':
        case 'PREVIEW_SHA_REQUIRED':
        case 'EXPLICIT_POSITIVE_UID_AND_ROUTE_ID_REQUIRED':
            throw new Error('Не удалось подтвердить удаление с указанными параметрами.', {
                cause: error,
            })
        case 'BINDING_COUNT_DRIFT':
        case 'ITEM_COUNT_DRIFT':
        case 'ROUTE_COUNT_DRIFT':
            throw new FullRouteDeleteStaleError(
                'Состав маршрута изменился. Повторите предпросмотр удаления.',
                {cause: error},
            )
    }
}

/** Удаляет выбранное определение целиком через D1 и проверяет его отсутствие отдельно. */
export const fullRouteDeleteRepository = {
    async preview(route: {uid: number; id: number}, isCurrent?: () => boolean) {
        const data = parseSchema(target, {uid: route.uid, measureRouteId: route.id})
        let plan: FullRouteDeletePlan
        try {
            plan = await diezApi.request(
                {iface: apiIfaces.hub, method: apiMethods.previewDeleteMeasureRoute, data},
                (value) => parseSchema(previewSchema, value, 'Не удалось подготовить удаление.'),
                {isCurrent},
            )
        } catch (error) {
            handleKnownRejection(error)
            throw new Error('Не удалось получить предпросмотр удаления маршрута.', {cause: error})
        }
        if (
            plan.uid !== data.uid ||
            plan.measureRouteId !== data.measureRouteId ||
            plan.itemCount !== plan.itemIds.length ||
            (plan.deletionMode === undefined
                ? plan.historicalReferencesPreserved !== undefined ||
                  plan.canDelete !==
                      (plan.diagnosisRouteReferences.length === 0 &&
                          plan.diagnosisRouteItemReferences.length === 0)
                : !plan.canDelete ||
                  plan.historicalReferencesPreserved !==
                      (plan.deletionMode === 'logical-tombstone-preserve-history') ||
                  (plan.deletionMode === 'logical-tombstone-preserve-history') !==
                      (plan.diagnosisRouteReferences.length > 0 ||
                          plan.diagnosisRouteItemReferences.length > 0))
        )
            throw new Error('Не удалось проверить план удаления маршрута.')
        return plan
    },

    async apply(plan: FullRouteDeletePlan, isCurrent?: () => boolean) {
        if (!plan.canDelete) throw new Error('Маршрут используется в диагностике.')
        try {
            const result = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.applyDeleteMeasureRoute,
                    data: {
                        uid: plan.uid,
                        measureRouteId: plan.measureRouteId,
                        expectedSourceSemanticSha256: plan.sourceSemanticSha256,
                        confirmation: 'DELETE_MEASURE_ROUTE',
                    },
                },
                (value) => parseSchema(appliedSchema, value),
                {isCurrent},
            )
            if (
                result.uid !== plan.uid ||
                result.measureRouteId !== plan.measureRouteId ||
                result.deletedRouteId !== plan.measureRouteId ||
                result.sourceSemanticSha256 !== plan.sourceSemanticSha256 ||
                (plan.deletionMode === 'logical-tombstone-preserve-history'
                    ? result.deletionMode !== plan.deletionMode ||
                      result.routeSoftDeleted !== true ||
                      result.databaseWriteCommandsSent[0] !==
                          'tombstoneMeasureRoutePreservingDiagnosis' ||
                      result.measureRouteItemsDeleted !== 0 ||
                      result.measureRouteDeviceBindingsDeleted !== 0 ||
                      result.historicalMeasureRouteItemsPreserved !== plan.itemCount ||
                      result.diagnosisRouteReferencesPreserved !==
                          plan.diagnosisRouteReferences.length ||
                      result.diagnosisRouteItemReferencesPreserved !==
                          plan.diagnosisRouteItemReferences.length
                    : result.measureRouteItemsDeleted !== plan.itemCount ||
                      result.measureRouteDeviceBindingsDeleted !== plan.bindingCount ||
                      result.databaseWriteCommandsSent[0] !== 'deleteMeasureRoute' ||
                      (plan.deletionMode === 'physical-delete' &&
                          (result.deletionMode !== 'physical-delete' ||
                              result.routeSoftDeleted !== false ||
                              result.historicalMeasureRouteItemsPreserved !== 0 ||
                              result.diagnosisRouteReferencesPreserved !== 0 ||
                              result.diagnosisRouteItemReferencesPreserved !== 0)))
            )
                throw new Error('Ответ удаления отличается от подтверждённого плана.')
        } catch (error) {
            handleKnownRejection(error)
            throw new FullRouteDeleteUncertainError({cause: error})
        }
        await fullRouteDeleteRepository.reconcile(plan, isCurrent)
    },

    async reconcile(plan: FullRouteDeletePlan, isCurrent?: () => boolean) {
        try {
            if (isCurrent?.() === false) throw new RequestContextChangedError()
            const routes = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.getMeasureRoutes,
                    data: {uid: plan.uid, ids: [plan.measureRouteId]},
                },
                (value) => parseSchema(z.array(routeObjectSchema), value),
                {isCurrent},
            )
            if (routes.length || isCurrent?.() === false)
                throw new Error('Удаление маршрута пока не подтверждено.')
        } catch (error) {
            throw new FullRouteDeleteUncertainError({cause: error})
        }
    },
}
