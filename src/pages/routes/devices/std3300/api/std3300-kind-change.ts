import {z} from 'zod'

import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    RequestContextChangedError,
} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {parseRoutes} from '../../../api/parsers'
import {routeIdSchema, routeObjectSchema} from '../../../api/schemas'
import {std3300RouteDeviceCode} from '../../../model/creation'
import {fingerprint} from '../../../utils/utils'
import {readStd3300FormFields, std3300ScalarModes} from '../model/std3300-form'

const sha = z.string().regex(/^[A-F0-9]{64}$/)
const kind = z.enum(['Signal', 'Scalar'])
const mode = z.enum(['Ordinary', ...std3300ScalarModes])
const previewSchema = z.object({
    success: z.literal(true),
    readOnly: z.literal(true),
    stage: z.literal('std3300-function-kind-v1'),
    uid: routeIdSchema,
    measureRouteId: routeIdSchema,
    targetItemId: routeIdSchema,
    fromKind: kind,
    toKind: kind,
    toMode: mode,
    sourceSemanticSha256: sha,
    planSemanticSha256: sha,
    plannedMeasureRoute: routeObjectSchema,
    itemIdPreserved: z.literal(true),
    deviceSnapshotPreserved: z.literal(true),
    deviceIoStarted: z.literal(false),
    databaseWriteCommandsSent: z.tuple([]),
    otherItemCountUnchanged: z.int().nonnegative(),
})
type Kind = z.infer<typeof kind>
type Mode = z.infer<typeof mode>
export type Std3300KindPlan = z.infer<typeof previewSchema>

/** Результат записи неизвестен, необходима независимая сверка. */
export class Std3300KindUncertainError extends Error {}

/** Сервер отклонил план из-за изменившейся версии маршрута. */
export class Std3300KindStaleError extends Error {}

/** Предпросмотр и атомарная смена типа с независимым чтением результата. */
export const std3300KindChangeRepository = {
    async preview(
        uid: number,
        measureRouteId: number,
        itemId: number,
        targetKind: Kind,
        targetMode: Mode,
        isCurrent?: () => boolean,
    ) {
        const plan = await diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.previewStd3300FunctionKindChange,
                data: {uid, measureRouteId, itemId, targetKind, targetMode},
            },
            (data) => parseSchema(previewSchema, data),
            {isCurrent},
        )
        const [planned] = parseRoutes([{...plan.plannedMeasureRoute, routeContractVersion: 5}], uid)
        const plannedItem = planned?.items.find(({id}) => id === itemId)
        const fields = plannedItem && readStd3300FormFields(plannedItem)
        if (
            plan.uid !== uid ||
            plan.measureRouteId !== measureRouteId ||
            plan.targetItemId !== itemId ||
            plan.toKind !== targetKind ||
            plan.toMode !== targetMode ||
            plan.fromKind === targetKind ||
            plan.plannedMeasureRoute.id !== measureRouteId ||
            plan.plannedMeasureRoute.uid !== uid ||
            plan.plannedMeasureRoute.targetDeviceTypeCode !== std3300RouteDeviceCode ||
            !planned ||
            planned.items.length !== plan.otherItemCountUnchanged + 1 ||
            fields?.inputKind !== targetKind ||
            fields.mode !== targetMode
        )
            throw new Error('Предпросмотр относится к другой функции.')
        return {plan, fields}
    },
    async reconcile(plan: Std3300KindPlan, isCurrent?: () => boolean) {
        try {
            if (isCurrent?.() === false) throw new RequestContextChangedError()
            const routes = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.getMeasureRoutes,
                    data: {uid: plan.uid, ids: [plan.measureRouteId], routeContractVersion: 5},
                },
                (data) => parseRoutes(data, plan.uid),
                {isCurrent},
            )
            const [saved] = routes
            if (routes.length !== 1 || saved?.id !== plan.measureRouteId)
                throw new Error('Получен другой маршрут.')
            const planned = parseSchema(z.array(routeObjectSchema), plan.plannedMeasureRoute.items)
            const expected = planned.find(({id}) => id === plan.targetItemId)
            const current = saved.items.find(({id}) => id === plan.targetItemId)
            // В v5 конфигурация функции совпадает с сохранённой, а привязки прибора опущены.
            const matches =
                !!expected &&
                !!current &&
                fingerprint(current.raw.measurementConfig) ===
                    fingerprint(expected.measurementConfig)
            return {route: saved, matches}
        } catch (error) {
            if (error instanceof RequestContextChangedError) throw error
            throw new Std3300KindUncertainError(
                'Результат записи не подтверждён. Проверьте маршрут повторным чтением.',
                {cause: error},
            )
        }
    },
    async apply(plan: Std3300KindPlan, isCurrent?: () => boolean) {
        if (isCurrent?.() === false) throw new RequestContextChangedError()
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.applyStd3300FunctionKindChange,
                    data: {
                        uid: plan.uid,
                        measureRouteId: plan.measureRouteId,
                        itemId: plan.targetItemId,
                        targetKind: plan.toKind,
                        targetMode: plan.toMode,
                        expectedSourceSemanticSha256: plan.sourceSemanticSha256,
                        expectedPlanSemanticSha256: plan.planSemanticSha256,
                    },
                },
                (data) =>
                    parseSchema(
                        z.object({
                            success: z.literal(true),
                            stage: z.literal(plan.stage),
                            phase: z.literal('apply-readback'),
                            uid: z.literal(plan.uid),
                            measureRouteId: z.literal(plan.measureRouteId),
                            itemId: z.literal(plan.targetItemId),
                            fromKind: z.literal(plan.fromKind),
                            toKind: z.literal(plan.toKind),
                            toMode: z.literal(plan.toMode),
                            sourceSemanticSha256: z.literal(plan.sourceSemanticSha256),
                            planSemanticSha256: z.literal(plan.planSemanticSha256),
                            originalItemCount: z.literal(plan.otherItemCountUnchanged + 1),
                            exactReadback: z.literal(true),
                            itemIdPreserved: z.literal(true),
                            deviceCommandsSent: z.tuple([]),
                            deviceIoStarted: z.literal(false),
                            automaticRetryAllowed: z.literal(false),
                            automaticResendAllowed: z.literal(false),
                        }),
                        data,
                    ),
                {isCurrent},
            )
        } catch (error) {
            if (error instanceof RequestContextChangedError) throw error
            if (
                error instanceof ApiResponseError &&
                /STD3300_KIND_PREVIEW_STALE|STD3300_KIND_LOCKED_SOURCE_SHA_DRIFT/.test(
                    error.message,
                )
            )
                throw new Std3300KindStaleError(
                    'Маршрут изменился. Обновите его и запросите предпросмотр заново.',
                    {cause: error},
                )
        }
        return std3300KindChangeRepository.reconcile(plan, isCurrent)
    },
}
