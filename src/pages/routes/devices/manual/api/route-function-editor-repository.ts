import {z} from 'zod'

import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    RequestContextChangedError,
} from '@/shared/api'
import {jsonSchema, parseSchema} from '@/shared/lib/validation'

import {routeIdSchema, routeObjectSchema, routeTextSchema} from '../../../api/schemas'
import type {Std500Direction} from '../../../model/editor-mutation'
import type {JsonObject} from '../../../model/types'
import {fingerprint} from '../../../utils/utils'

export type RouteFunctionDeviceCode = 16 | 22
export type RouteFunctionCollisionAction = 'replace' | 'allow-duplicate'
export type RouteFunctionGroupPaste = {
    fulcrumNo: number
    clipboardItems: JsonObject[]
    collisionAction?: RouteFunctionCollisionAction
} & ({action: 'paste-fulcrum'} | {action: 'paste-direction'; direction: Std500Direction})
export type RouteFunctionMutation =
    | {action: 'add'; item: JsonObject; collisionAction?: RouteFunctionCollisionAction}
    | {action: 'edit'; itemId: number; item: JsonObject}
    | {action: 'delete'; itemId: number}
    | {action: 'delete-fulcrum'; fulcrumNo: number}
    | {action: 'delete-direction'; fulcrumNo: number; direction: Std500Direction}
    | RouteFunctionGroupPaste

const itemSchema = z
    .object({
        id: z.int().refine((value) => value !== 0),
        tagAddr: routeTextSchema.nullable(),
        deviceId: routeIdSchema.nullable().optional(),
        devicePath: routeTextSchema.nullable().optional(),
        enabled: z.boolean(),
        sortOrder: z.int().nonnegative(),
        measurementConfig: routeObjectSchema,
    })
    .catchall(jsonSchema)
const routeSchema = z
    .object({
        id: routeIdSchema,
        uid: routeIdSchema,
        routeTypeId: routeIdSchema,
        targetDeviceTypeCode: z.int().nullable(),
        name: routeTextSchema,
        items: z
            .array(itemSchema)
            .refine((rows) => new Set(rows.map(({id}) => id)).size === rows.length),
    })
    .catchall(jsonSchema)

export type RouteFunctionRawRoute = z.infer<typeof routeSchema>
type RouteFunctionItem = z.infer<typeof itemSchema>

const metadataSchema = z.object({
    success: z.literal(true),
    uid: routeIdSchema,
    measureRouteId: routeIdSchema,
    targetDeviceTypeCode: z.union([z.literal(16), z.literal(22)]),
    action: z.enum([
        'add',
        'edit',
        'delete',
        'delete-fulcrum',
        'delete-direction',
        'paste-fulcrum',
        'paste-direction',
    ]),
    sourceSemanticSha256: z.string().regex(/^[A-F0-9]{64}$/),
    planSemanticSha256: z.string().regex(/^[A-F0-9]{64}$/),
    addedTemporaryItemId: z.literal(-1).nullable(),
    changedItemId: routeIdSchema.nullable(),
    removedItemIds: z.array(routeIdSchema),
    routeRemovalOnEmpty: z.boolean(),
    routeEmptyAfterDelete: z.boolean().optional(),
    deviceIoStarted: z.literal(false),
})
const previewSchema = metadataSchema.extend({
    stage: z.literal('route48-g3c2-function-editor'),
    readOnly: z.literal(true),
    plannedMeasureRoute: routeSchema,
})
const applySchema = metadataSchema.extend({
    stage: z.literal('route48-g3c2-function-edit'),
    phase: z.literal('apply-readback'),
    apiWriteReturned: z.literal(true),
    exactReadback: z.literal(true),
    persistedItemId: routeIdSchema.nullable(),
    writeResult: routeObjectSchema,
})

export type RouteFunctionPlan = z.infer<typeof previewSchema> & {mutation: RouteFunctionMutation}
type VerifiedResult = {
    route: RouteFunctionRawRoute | null
    functionId: number | null
    historyUnconfirmed?: true
}

/** Сервер требует выбрать способ обработки совпадающих функций. */
export class RouteFunctionCollisionError extends Error {}

/** Сохранённое определение изменилось после предпросмотра. */
export class RouteFunctionStaleError extends Error {}

/** Результат записи нельзя подтвердить до повторной сверки. */
export class RouteFunctionUncertainError extends Error {
    readonly plan: RouteFunctionPlan

    constructor(plan: RouteFunctionPlan, options?: ErrorOptions) {
        super(
            'Результат записи не подтверждён. Перечитайте маршрут перед повторной записью.',
            options,
        )
        this.plan = plan
    }
}

/** Проверяет, создаёт ли операция G3.C2 одновременно несколько функций. */
export function isRouteFunctionGroupPaste(
    mutation: RouteFunctionMutation,
): mutation is RouteFunctionGroupPaste {
    return mutation.action === 'paste-fulcrum' || mutation.action === 'paste-direction'
}

function assertPreview(plan: z.infer<typeof previewSchema>, mutation: RouteFunctionMutation) {
    const route = plan.plannedMeasureRoute
    const newIds = route.items.filter(({id}) => id < 0).map(({id}) => id)
    const groupPaste = isRouteFunctionGroupPaste(mutation)
    if (
        route.uid !== plan.uid ||
        route.id !== plan.measureRouteId ||
        route.targetDeviceTypeCode !== plan.targetDeviceTypeCode ||
        plan.action !== mutation.action ||
        plan.routeRemovalOnEmpty ||
        Boolean(plan.routeEmptyAfterDelete) !== (route.items.length === 0) ||
        (groupPaste
            ? !newIds.length || newIds.length !== mutation.clipboardItems.length
            : fingerprint(newIds) !==
              fingerprint(plan.addedTemporaryItemId === null ? [] : [plan.addedTemporaryItemId])) ||
        (plan.changedItemId !== null && !route.items.some(({id}) => id === plan.changedItemId))
    )
        throw new Error('Предпросмотр содержит некорректные данные маршрута.')
    if (
        (mutation.action === 'add' &&
            (plan.removedItemIds.length ||
                (plan.addedTemporaryItemId === null) === (plan.changedItemId === null))) ||
        (mutation.action === 'edit' &&
            (plan.changedItemId !== mutation.itemId ||
                plan.addedTemporaryItemId !== null ||
                plan.removedItemIds.length)) ||
        (mutation.action === 'delete' &&
            (plan.changedItemId !== null ||
                plan.addedTemporaryItemId !== null ||
                plan.removedItemIds.length !== 1 ||
                plan.removedItemIds[0] !== mutation.itemId ||
                route.items.some(({id}) => id === mutation.itemId))) ||
        ((mutation.action === 'delete-fulcrum' || mutation.action === 'delete-direction') &&
            (plan.changedItemId !== null ||
                plan.addedTemporaryItemId !== null ||
                plan.removedItemIds.length === 0 ||
                new Set(plan.removedItemIds).size !== plan.removedItemIds.length ||
                route.items.some(({id}) => plan.removedItemIds.includes(id)))) ||
        (groupPaste &&
            (plan.addedTemporaryItemId !== null ||
                plan.changedItemId !== null ||
                (mutation.collisionAction !== 'replace' && plan.removedItemIds.length !== 0)))
    )
        throw new Error('Предпросмотр не соответствует выбранному действию.')
}

function acknowledgementIds(response: z.infer<typeof applySchema>, plan: RouteFunctionPlan) {
    for (const key of Object.keys(metadataSchema.shape) as (keyof typeof metadataSchema.shape)[]) {
        if (fingerprint(response[key]) !== fingerprint(plan[key]))
            throw new Error('Подтверждение записи не соответствует предпросмотру.')
    }
    if (
        response.writeResult.routeDeleted === true ||
        response.writeResult.routeSoftDeleted === true
    )
        throw new Error('Сервер не подтвердил сохранение определения маршрута.')
    const appended = plan.plannedMeasureRoute.items.filter(({id}) => id < 0)
    if (!appended.length) {
        if (response.persistedItemId !== null)
            throw new Error('Ответ содержит неожиданный идентификатор функции.')
        return new Map<number, number>()
    }
    const map = parseSchema(routeObjectSchema, response.writeResult.itemIdMap)
    const ids = new Map<number, number>()
    const occupied = new Set([
        ...plan.removedItemIds,
        ...plan.plannedMeasureRoute.items.filter(({id}) => id > 0).map(({id}) => id),
    ])
    for (const {id} of appended) {
        const persisted = parseSchema(routeIdSchema, map[String(id)])
        if (occupied.has(persisted)) throw new Error('Не удалось подтвердить ID новых функций.')
        occupied.add(persisted)
        ids.set(id, persisted)
    }
    if (
        Object.keys(map).length !== ids.size ||
        response.persistedItemId !==
            (plan.addedTemporaryItemId === null ? null : ids.get(plan.addedTemporaryItemId))
    )
        throw new Error('Не удалось подтвердить создание новой функции.')
    return ids
}

function itemState(item: RouteFunctionItem) {
    return {
        tagAddr: item.tagAddr,
        enabled: item.enabled,
        sortOrder: item.sortOrder,
        deviceId: item.deviceId ?? null,
        devicePath: item.devicePath ?? null,
        measurementConfig: item.measurementConfig,
    }
}

function routeState(route: RouteFunctionRawRoute) {
    return {
        id: route.id,
        uid: route.uid,
        routeTypeId: route.routeTypeId,
        targetDeviceTypeCode: route.targetDeviceTypeCode,
        name: route.name,
        deviceSnapshot: route.deviceSnapshot ?? null,
        std3300Editor: route.std3300Editor ?? null,
    }
}

function verifyRoute(
    plan: RouteFunctionPlan,
    actual: RouteFunctionRawRoute | null,
    persistedIds?: ReadonlyMap<number, number>,
): VerifiedResult {
    const expected = plan.plannedMeasureRoute
    if (
        !actual ||
        plan.routeRemovalOnEmpty ||
        fingerprint(routeState(actual)) !== fingerprint(routeState(expected)) ||
        actual.items.length !== expected.items.length
    )
        throw new Error('Сохранённый маршрут отличается от предпросмотра.')

    const expectedIds = new Set(expected.items.filter(({id}) => id > 0).map(({id}) => id))
    const actualById = new Map(actual.items.map((item) => [item.id, item]))
    if (plan.removedItemIds.some((id) => actualById.has(id)))
        throw new Error('В сохранённом маршруте остались удаляемые функции.')
    const newByState = new Map<string, number[]>()
    if (!persistedIds) {
        for (const row of actual.items) {
            if (expectedIds.has(row.id)) continue
            const state = fingerprint(itemState(row))
            const ids = newByState.get(state) ?? []
            ids.push(row.id)
            newByState.set(state, ids)
        }
    }
    let newItemId: number | null = null
    for (const item of expected.items) {
        const state = fingerprint(itemState(item))
        const id =
            item.id > 0
                ? item.id
                : persistedIds
                  ? persistedIds.get(item.id)
                  : newByState.get(state)?.pop()
        const read = id === undefined ? undefined : actualById.get(id)
        if (!read || fingerprint(itemState(read)) !== state)
            throw new Error('Сохранённые функции отличаются от предпросмотра.')
        if (item.id === plan.addedTemporaryItemId) newItemId = read.id
    }
    return {route: actual, functionId: newItemId ?? plan.changedItemId}
}

function throwFunctionValidationError(error: ApiResponseError) {
    const code = error.message.match(/ROUTE48_G3C2_([A-Z0-9_]+)/u)?.[1]
    let message: string | undefined
    if (code?.startsWith('STD510_') || code?.startsWith('FALCON_')) {
        const device = code.startsWith('STD510_') ? 'СТД-510' : 'Falcon'
        message = `Не удалось применить параметры функции ${device}. Проверьте настройки измерения и повторите попытку.`
    } else if (code === 'ITEM_NOT_FOUND') {
        message = 'Функция больше не существует. Обновите маршрут и выберите актуальную функцию.'
    } else if (
        code === 'ROUTE_HEADER_DEVICE_MISMATCH_CONVERT_FIRST' ||
        code === 'FOREIGN_ITEM_CONVERT_FIRST' ||
        code === 'DEVICE_RAW_TEXT_MISMATCH'
    ) {
        message =
            'Маршрут содержит настройки другого прибора. Для редактирования требуется пересчёт параметров.'
    } else if (code?.startsWith('FULCRUM_')) {
        message = 'Введите положительный целый номер опоры.'
    } else if (
        code &&
        /^(DIRECTION|TYPE|MODE|UNITS|GAIN|SYNCH|RAW_COMMENT|UPPER_FREQ|SIZE|AVG|FILTER|NEGATIVE_FILTER|STANDARD_WRAPPER|UNIT_CHANNEL)(?:_|$)/u.test(
            code,
        )
    ) {
        message =
            'Не удалось применить параметры функции. Проверьте настройки измерения и повторите попытку.'
    }
    if (message) throw new Error(message, {cause: error})
}

function throwKnownWriteError(error: unknown) {
    if (error instanceof RequestContextChangedError) throw error
    if (!(error instanceof ApiResponseError)) return
    if (error.message.includes('ROUTE48_G3C2_DB_UNAVAILABLE'))
        throw new Error('Не удалось сохранить изменение. Попробуйте позже.', {
            cause: error,
        })
    if (
        /ROUTE48_G3C2_(PREVIEW_STALE|STALE_SOURCE_SHA|STALE_PLAN_SHA|SOURCE_ROUTE_NOT_FOUND|LOCKED_ROUTE_IDENTITY_DRIFT|COLLISION_DECISION_REQUIRED|EDIT_ID_BINDING_OR_TAG_DRIFT|PLAN_PAYLOAD_DRIFT|ITEM_NOT_FOUND)\b/u.test(
            error.message,
        ) ||
        error.message.includes('ROUTE48_G3B_SOURCE_ROUTE_NOT_FOUND')
    )
        throw new RouteFunctionStaleError(
            'Маршрут изменился. Обновите его и повторите предпросмотр.',
            {cause: error},
        )
    if (
        /ROUTE48_G3C2_EMPTY_ROUTE_(REFERENCED_BY_DIAGNOSIS_ROUTE|ITEMS_REFERENCED_BY_DIAGNOSIS)/u.test(
            error.message,
        ) ||
        /Нельзя удалить measure_route_item #\d+: он используется диагностическим маршрутом/u.test(
            error.message,
        )
    )
        throw new Error(
            'Маршрут или его функция используется в расчётном маршруте. Удаление отменено.',
            {cause: error},
        )
    throwFunctionValidationError(error)
}

/** Работает с полным контрактом чтения, с которым сервер проверяет G3.C2. */
export const routeFunctionEditorRepository = {
    async read(
        uid: number,
        routeId: number,
        isCurrent?: () => boolean,
    ): Promise<RouteFunctionRawRoute | null> {
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.getMeasureRoutes,
                data: {
                    uid: parseSchema(routeIdSchema, uid),
                    ids: [parseSchema(routeIdSchema, routeId)],
                },
            },
            (data) => {
                const rows = parseSchema(z.array(routeSchema).max(1), data)
                const route = rows[0]
                if (
                    route &&
                    (route.uid !== uid ||
                        route.id !== routeId ||
                        route.items.some(({id}) => id < 1))
                )
                    throw new Error('Не удалось прочитать настройки маршрута.')
                return route ?? null
            },
            {isCurrent},
        )
    },
    async preview(
        route: {uid: number; id: number},
        targetDeviceTypeCode: RouteFunctionDeviceCode,
        mutation: RouteFunctionMutation,
        isCurrent?: () => boolean,
    ): Promise<RouteFunctionPlan> {
        try {
            const plan = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.previewMeasureRouteFunctionEdit,
                    data: {
                        uid: parseSchema(routeIdSchema, route.uid),
                        measureRouteId: parseSchema(routeIdSchema, route.id),
                        targetDeviceTypeCode,
                        mutation,
                    },
                },
                (data) => parseSchema(previewSchema, data, 'Не удалось подготовить предпросмотр.'),
                {isCurrent},
            )
            if (
                plan.uid !== route.uid ||
                plan.measureRouteId !== route.id ||
                plan.targetDeviceTypeCode !== targetDeviceTypeCode
            )
                throw new Error('Предпросмотр относится к другому маршруту.')
            assertPreview(plan, mutation)
            return {...plan, mutation}
        } catch (error) {
            if (
                error instanceof ApiResponseError &&
                error.message.includes('ROUTE48_G3C2_DB_UNAVAILABLE')
            )
                throw new Error('Не удалось подготовить предпросмотр. Попробуйте позже.', {
                    cause: error,
                })
            if (
                error instanceof ApiResponseError &&
                error.message.includes('ROUTE48_G3C2_COLLISION_DECISION_REQUIRED')
            )
                throw new RouteFunctionCollisionError(
                    'Такая функция уже существует. Выберите способ добавления.',
                    {cause: error},
                )
            if (error instanceof ApiResponseError) throwFunctionValidationError(error)
            throw error
        }
    },
    async apply(plan: RouteFunctionPlan, isCurrent?: () => boolean): Promise<VerifiedResult> {
        let persistedIds: ReadonlyMap<number, number> | undefined
        try {
            const response = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.applyMeasureRouteFunctionEdit,
                    data: {
                        uid: plan.uid,
                        measureRouteId: plan.measureRouteId,
                        targetDeviceTypeCode: plan.targetDeviceTypeCode,
                        mutation: plan.mutation,
                        expectedSourceSemanticSha256: plan.sourceSemanticSha256,
                        expectedPlanSemanticSha256: plan.planSemanticSha256,
                        ...(plan.action === 'delete-direction' || plan.action === 'delete-fulcrum'
                            ? {confirmGroupDeletion: true}
                            : {}),
                    },
                },
                (data) => parseSchema(applySchema, data),
                {isCurrent},
            )
            persistedIds = acknowledgementIds(response, plan)
        } catch (error) {
            throwKnownWriteError(error)
        }
        try {
            if (isCurrent?.() === false) throw new Error('Контекст редактирования изменился.')
            const result = verifyRoute(
                plan,
                await routeFunctionEditorRepository.read(plan.uid, plan.measureRouteId, isCurrent),
                persistedIds,
            )
            return plan.removedItemIds.length && !persistedIds
                ? {...result, historyUnconfirmed: true}
                : result
        } catch (error) {
            throw new RouteFunctionUncertainError(plan, {cause: error})
        }
    },
    async reconcile(plan: RouteFunctionPlan, isCurrent?: () => boolean): Promise<VerifiedResult> {
        try {
            const result = verifyRoute(
                plan,
                await routeFunctionEditorRepository.read(plan.uid, plan.measureRouteId, isCurrent),
            )
            return plan.removedItemIds.length ? {...result, historyUnconfirmed: true} : result
        } catch (error) {
            throw new RouteFunctionUncertainError(plan, {cause: error})
        }
    },
}
