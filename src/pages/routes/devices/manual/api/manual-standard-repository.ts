import {z} from 'zod'

import {ApiResponseError, apiIfaces, diezApi, standardRouteMethods} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {routesRepository} from '../../../api/routes-repository'
import {routeIdSchema, routeObjectSchema} from '../../../api/schemas'
import {emptyRouteDevices, type ManualRouteFamily} from '../../../model/creation'
import type {Std500RouteKind} from '../../../model/editor-mutation'
import {fingerprint} from '../../../utils/utils'
import {matchesDisplayedRoute} from '../utils/manual-route-readback'
import {routeFunctionEditorRepository} from './route-function-editor-repository'

const sha = z.string().regex(/^[A-F0-9]{64}$/)
const standardGroupSchema = z.object({
    fulcrumNo: z.number().int().min(1).max(1000),
    direction: z.enum(['Vert', 'Horz', 'Axial']).optional(),
})
export type ManualStandardGroup = z.infer<typeof standardGroupSchema>
const previewSchema = z.object({
    uid: routeIdSchema,
    measureRouteId: routeIdSchema,
    routeKind: z.enum(['MAIN', 'SPECIAL', 'RMS']),
    readOnly: z.literal(true),
    standardGroup: standardGroupSchema.optional(),
    sourceItemCount: z.int().nonnegative().optional(),
    sourceSemanticSha256: sha,
    planSemanticSha256: sha,
    items: z.array(routeObjectSchema).min(1),
    plannedMeasureRoute: routeObjectSchema,
})
export type StandardFamily = keyof typeof standardRouteMethods
export type ManualStandardPlan = Omit<z.infer<typeof previewSchema>, 'readOnly'> & {
    family: StandardFamily
}

export type ManualStandardRecovery = {
    session: symbol
    plan: ManualStandardPlan
    previousIds: number[]
    phase: 'writing' | 'verify'
}

/** Определяет явный отказ сервера до записи стандартного состава. */
export function isStandardWriteRejected(error: unknown) {
    return (
        error instanceof ApiResponseError &&
        (/(?:STD500|STD510|FALCON)_STANDARD_(?:PREVIEW_STALE|ROUTE_KIND_MISMATCH|DEVICE_MISMATCH|DEVICE_BINDING_UNSUPPORTED|IDENTITY_DRIFT|PLAN_DRIFT|WRITER_IDENTITY_MISMATCH|CONFIGURATION_INVALID|SPECIAL_SPIN_REQUIRED|SPECIAL_CALCULATION_OUT_OF_RANGE|SNAPSHOT_UNSUPPORTED|UNIT_NOT_FOUND|GROUP_(?:OCCUPIED|FULCRUM_NOT_FOUND|EMPTY)|CONFIRM_REQUIRED)\b/u.test(
            error.message,
        ) ||
            /Нельзя удалить measure_route_item #\d+: он используется диагностическим маршрутом\./u.test(
                error.message,
            ))
    )
}

/** Объясняет оператору, какие данные нужны для формирования маршрута. */
export function standardRouteErrorMessage(error: unknown) {
    const message = error instanceof Error ? error.message : ''
    if (message.includes('_STANDARD_GROUP_OCCUPIED'))
        return 'В выбранной опоре или направлении уже есть функции.'
    if (message.includes('_STANDARD_GROUP_FULCRUM_NOT_FOUND'))
        return 'В конфигурации агрегата нет опоры с указанным номером.'
    if (
        /FALCON_STANDARD_(?:SPECIAL_SPIN_REQUIRED|CONFIGURATION_INVALID: (?:masterShaftNo|MASTER_FO_MAX|REFERENCE_SHAFT))/u.test(
            message,
        )
    )
        return 'Проверьте задающий вал и частоту вращения в конфигурации агрегата.'
    if (message.includes('FALCON_STANDARD_CONFIGURATION_INVALID: master.maxSpeed'))
        return 'Для основного маршрута нужна уставка виброскорости задающего блока.'
    if (/FALCON_STANDARD_(?:BEARINGS|HARMONIC|CONFIGURATION_INVALID: bearings)/u.test(message))
        return 'Проверьте тип и модель подшипника в конфигурации агрегата.'
    if (message.includes('FALCON_STANDARD_SPECIAL_CALCULATION_OUT_OF_RANGE'))
        return 'При заданной частоте вращения невозможно подобрать размер спектра специального маршрута.'
    if (message.includes('FALCON_STANDARD_CONFIGURATION_INVALID'))
        return 'Проверьте состав агрегата и связи его валов.'
    if (/AGGREGATE_FULCRUM_|FALCON_STANDARD_FULCRUMS_/u.test(message))
        return 'Не удалось определить опоры маршрута. Проверьте их номера и привязку к валам.'
    if (
        /(?:FALCON|STD500|STD510)_STANDARD_(?:SNAPSHOT_UNSUPPORTED|DEVICE_BINDING_UNSUPPORTED|DEVICE_MISMATCH)/u.test(
            message,
        )
    )
        return 'Нельзя заменить состав маршрута. Проверьте выбранный прибор и привязки функций.'
    return message || 'Не удалось сформировать маршрут.'
}

export const manualStandardRepository = {
    async checkComposition(
        family: ManualRouteFamily,
        uid: number,
        routeKind: Std500RouteKind,
        isCurrent: () => boolean,
    ) {
        const composition = await diezApi.request(
            {
                iface: apiIfaces.hub,
                method: standardRouteMethods[family].preview,
                data: {uid, routeKind},
            },
            (data) =>
                parseSchema(
                    z.object({
                        uid: routeIdSchema,
                        routeKind: previewSchema.shape.routeKind,
                        targetDeviceTypeCode: z.int(),
                        items: previewSchema.shape.items,
                        readOnly: z.literal(true),
                    }),
                    data,
                ),
            {isCurrent},
        )
        if (
            composition.uid !== uid ||
            composition.routeKind !== routeKind ||
            composition.targetDeviceTypeCode !== emptyRouteDevices[family].code
        )
            throw new Error('Состав сформирован для другого агрегата, прибора или вида маршрута.')
    },
    async preview(
        family: StandardFamily,
        uid: number,
        measureRouteId: number,
        routeKind: Std500RouteKind,
        isCurrent: () => boolean,
        standardGroup?: ManualStandardGroup,
    ) {
        const plan = await diezApi.request(
            {
                iface: apiIfaces.hub,
                method: standardRouteMethods[family].preview,
                data: {uid, measureRouteId, routeKind, ...(standardGroup && {standardGroup})},
            },
            (data) => parseSchema(previewSchema, data),
            {isCurrent},
        )
        if (
            plan.uid !== uid ||
            plan.measureRouteId !== measureRouteId ||
            plan.routeKind !== routeKind
        )
            throw new Error('Предпросмотр относится к другому маршруту.')
        if (fingerprint(plan.standardGroup ?? null) !== fingerprint(standardGroup ?? null))
            throw new Error('Сервер не подтвердил добавление в выбранную группу.')
        if (
            plan.plannedMeasureRoute.uid !== uid ||
            plan.plannedMeasureRoute.id !== measureRouteId ||
            plan.plannedMeasureRoute.targetDeviceTypeCode !== emptyRouteDevices[family].code ||
            !Array.isArray(plan.plannedMeasureRoute.items)
        )
            throw new Error('Предпросмотр содержит некорректный маршрут.')
        return {...plan, family}
    },
    async readSaved(plan: ManualStandardPlan, previousIds: number[], isCurrent: () => boolean) {
        const complete = await routeFunctionEditorRepository.read(
            plan.uid,
            plan.measureRouteId,
            isCurrent,
        )
        const routes = await routesRepository.getRoutes(plan.uid, isCurrent)
        const saved = routes.find((item) => item.id === plan.measureRouteId)
        if (
            !saved ||
            !complete ||
            !matchesDisplayedRoute(complete, saved, emptyRouteDevices[plan.family].code) ||
            saved.raw.targetDeviceTypeCode !== emptyRouteDevices[plan.family].code ||
            saved.items.length !== plan.items.length
        )
            throw new Error('Сохранённый маршрут не совпал с предпросмотром.')
        const planned = plan.plannedMeasureRoute
        if (
            planned.uid !== saved.uid ||
            planned.id !== saved.id ||
            planned.routeTypeId !== saved.routeTypeId ||
            planned.name !== saved.name ||
            planned.targetDeviceTypeCode !== saved.raw.targetDeviceTypeCode ||
            fingerprint(planned.deviceSnapshot ?? null) !==
                fingerprint(saved.raw.deviceSnapshot ?? null) ||
            fingerprint(planned.std3300Editor ?? null) !==
                fingerprint(saved.raw.std3300Editor ?? null) ||
            !Array.isArray(planned.items)
        )
            throw new Error('Сохранённый заголовок не совпал с предпросмотром.')
        const oldIds = new Set(previousIds)
        const itemState = (item: Record<string, unknown>, retained: boolean) => ({
            retainedId: retained ? item.id : null,
            tagAddr: item.tagAddr ?? null,
            enabled: item.enabled !== false,
            sortOrder: item.sortOrder,
            deviceId: item.deviceId ?? null,
            devicePath: item.devicePath ?? null,
            measurementConfig: item.measurementConfig,
        })
        const expected = planned.items.map((value) => {
            if (!value || typeof value !== 'object' || Array.isArray(value))
                throw new Error('Некорректная функция предпросмотра.')
            const item = value as Record<string, unknown>
            return itemState(item, Number(item.id) > 0)
        })
        const actual = complete.items
            .map((item) => itemState(item, oldIds.has(item.id)))
            .sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder))
        if (
            saved.items.some((item) => !Number.isSafeInteger(item.id) || item.id <= 0) ||
            new Set(saved.items.map((item) => item.id)).size !== saved.items.length ||
            fingerprint(actual) !== fingerprint(expected)
        )
            throw new Error('Состав маршрута не совпал с предпросмотром.')
        return saved
    },
    async apply(plan: ManualStandardPlan, isCurrent: () => boolean) {
        const response = await diezApi.request(
            {
                iface: apiIfaces.hub,
                method: standardRouteMethods[plan.family].apply,
                data: {
                    uid: plan.uid,
                    measureRouteId: plan.measureRouteId,
                    routeKind: plan.routeKind,
                    expectedSourceSemanticSha256: plan.sourceSemanticSha256,
                    expectedPlanSemanticSha256: plan.planSemanticSha256,
                    ...(plan.standardGroup
                        ? {standardGroup: plan.standardGroup, confirmAdd: true}
                        : {confirmReplace: true}),
                },
            },
            (data) =>
                parseSchema(
                    z.object({
                        success: z.literal(true),
                        exactReadback: z.literal(true),
                        measureRouteId: routeIdSchema,
                    }),
                    data,
                ),
            {isCurrent},
        )
        if (response.measureRouteId !== plan.measureRouteId)
            throw new Error('Подтверждён другой маршрут.')
    },
}
