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
import type {JsonObject, MeasureRoute} from '../../../model/types'
import {RouteCopyVerificationMismatch} from '../../../utils/route-copy-verification'
import {fingerprint} from '../../../utils/utils'
import {
    buildStd3300FunctionPlan,
    std3300ExpectedItems,
    std3300WireItems,
    type Std3300FunctionCommand,
    type Std3300FunctionPlan,
} from '../model/std3300-edit'

export {Std3300DuplicateError} from '../model/std3300-edit'
export type {Std3300FunctionCommand, Std3300FunctionPlan} from '../model/std3300-edit'

type VerifiedResult = {
    route: MeasureRoute | null
    functionId: number | null
    historyUnconfirmed?: true
}

/** Определение изменилось после подтверждения команды. */
export class Std3300StaleError extends Error {}

/** Запись могла выполниться, поэтому до повторного чтения её нельзя повторять. */
export class Std3300UncertainError extends Error {
    readonly plan: Std3300FunctionPlan

    constructor(plan: Std3300FunctionPlan, options?: ErrorOptions) {
        super(
            'Не удалось подтвердить результат записи. Перечитайте маршрут перед повторной записью.',
            options,
        )
        this.plan = plan
    }
}

function deviceExtension(route: MeasureRoute, replaceWhole = false) {
    if (
        replaceWhole &&
        (route.raw.targetDeviceTypeCode !== 18 || !route.raw.deviceExtension?.config)
    )
        return {
            kind: 'STD3300',
            contractVersion: 1,
            config: {usedChannels: 1, channelSensitivity1: 100, channelSensitivity2: 100},
        }
    if (route.raw.deviceSnapshot && !replaceWhole)
        throw new Error('Этот маршрут прочитан с прибора. Изменение его состава пока недоступно.')
    const extension = route.raw.deviceExtension
    if (extension?.kind !== 'STD3300' || extension.contractVersion !== 1 || !extension.config)
        throw new Error('Нет настроек СТД-3300, необходимых для редактирования маршрута.')
    return {
        kind: extension.kind,
        contractVersion: extension.contractVersion,
        config: extension.config,
    }
}

function routeHeader(route: MeasureRoute, replaceWhole = false) {
    return {
        id: route.id,
        uid: route.uid,
        routeTypeId: route.routeTypeId,
        name: route.raw.name ?? '',
        deviceSnapshot: replaceWhole ? null : (route.raw.deviceSnapshot ?? null),
        targetDeviceTypeCode: replaceWhole ? 18 : (route.raw.targetDeviceTypeCode ?? null),
        deviceExtension: deviceExtension(route, replaceWhole),
    }
}

async function readRoute(uid: number, id: number, isCurrent?: () => boolean) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.getMeasureRoutes,
            data: {
                uid: parseSchema(routeIdSchema, uid),
                ids: [parseSchema(routeIdSchema, id)],
                routeContractVersion: 5,
            },
        },
        (data) => {
            const routes = parseRoutes(data, uid)
            if (routes.length > 1 || (routes[0] && routes[0].id !== id))
                throw new Error('Получен другой измерительный маршрут.')
            return routes[0] ?? null
        },
        {isCurrent},
    )
}

function getAcknowledgedItemIds(
    ack: JsonObject,
    plan: Std3300FunctionPlan,
): Record<string, number> | null {
    if (
        ack.routeContractVersion !== 5 ||
        ack.routeIdMap != null ||
        (ack.routeSoftDeleted === true
            ? !plan.routeRemovalOnEmpty ||
              ack.measureRouteItemsDeleted !== 0 ||
              ack.measureRouteDeviceBindingsDeleted !== 0 ||
              ack.historicalMeasureRouteItemsPreserved !== plan.base.items.length ||
              typeof ack.diagnosisRouteReferencesPreserved !== 'number' ||
              !Number.isSafeInteger(ack.diagnosisRouteReferencesPreserved) ||
              ack.diagnosisRouteReferencesPreserved < 0 ||
              typeof ack.diagnosisRouteItemReferencesPreserved !== 'number' ||
              !Number.isSafeInteger(ack.diagnosisRouteItemReferencesPreserved) ||
              ack.diagnosisRouteItemReferencesPreserved < 0 ||
              ack.diagnosisRouteReferencesPreserved + ack.diagnosisRouteItemReferencesPreserved < 1
            : ack.measureRouteItemsDeleted !== plan.removedItemIds.length)
    )
        throw new Error('Не удалось проверить результат сохранения.')
    if (plan.routeRemovalOnEmpty) {
        if (
            ack.routeDeleted !== true ||
            ack.measureRoutesDeleted !== 1 ||
            ack.measureRoutesSaved !== 0 ||
            ack.measureRouteItemsSaved !== 0 ||
            ack.itemIdMap != null
        )
            throw new Error('Не удалось подтвердить удаление маршрута.')
        return null
    }
    if (
        ack.routeDeleted === true ||
        ack.measureRoutesSaved !== 1 ||
        ack.measureRouteItemsSaved !== plan.items.length
    )
        throw new Error('Не удалось подтвердить сохранение состава маршрута.')
    const added = plan.items.filter(({id}) => id < 0)
    if (!added.length) {
        if (ack.itemIdMap != null)
            throw new Error('После операции изменился идентификатор функции.')
        return null
    }
    const map = parseSchema(routeObjectSchema, ack.itemIdMap)
    const ids = Object.fromEntries(
        added.map(({id}) => [String(id), parseSchema(routeIdSchema, map[String(id)])]),
    )
    if (
        Object.keys(map).length !== added.length ||
        new Set(Object.values(ids)).size !== added.length ||
        Object.values(ids).some((id) => plan.base.items.some((item) => item.id === id))
    )
        throw new Error('Не удалось определить идентификатор новой функции.')
    return ids
}

function verifyReadback(
    plan: Std3300FunctionPlan,
    read: MeasureRoute | null,
    acknowledgedIds: Record<string, number> | null,
): VerifiedResult {
    if (plan.routeRemovalOnEmpty && !read) return {route: null, functionId: null}
    if (
        plan.routeRemovalOnEmpty ||
        !read ||
        fingerprint(routeHeader(read)) !==
            fingerprint(
                routeHeader(
                    plan.base,
                    plan.command.action === 'replace-standard' &&
                        plan.command.scope.kind === 'route',
                ),
            )
    )
        throw new Error('Сохранённый маршрут отличается от запланированного.')

    const saved = std3300WireItems(read)
    const baseIds = new Set(plan.base.items.map(({id}) => id))
    const expectedItems = std3300ExpectedItems(plan)
    const added = expectedItems.filter(({id}) => id < 0)
    const newItems = saved.filter(({id}) => !baseIds.has(id))
    if (
        added.length !== newItems.length ||
        (acknowledgedIds &&
            added.some(({id}, index) => acknowledgedIds[String(id)] !== newItems[index]?.id))
    )
        throw new Error('Прочитанный идентификатор новой функции отличается от ожидаемого.')
    const newIds = Object.fromEntries(added.map(({id}, index) => [String(id), newItems[index]!.id]))
    const expected = expectedItems.map((item) =>
        item.id < 0 ? {...item, id: newIds[String(item.id)]} : item,
    )
    if (fingerprint(expected) !== fingerprint(saved))
        throw new Error('Сохранённый состав маршрута отличается от запланированного.')
    const editedId =
        plan.command.action === 'edit' || plan.command.action === 'change-scalar-mode'
            ? plan.command.itemId
            : null
    return {route: read, functionId: newItems[0]?.id ?? editedId}
}

function rejectKnownWriteError(error: unknown) {
    if (error instanceof RequestContextChangedError) throw error
    if (!(error instanceof ApiResponseError)) return
    const message = error.message
    if (message.includes('STD3300_STANDARD_REPLACE_FULCRUMS_STALE'))
        throw new Std3300StaleError(
            'Конфигурация опор изменилась. Повторите формирование маршрута.',
            {cause: error},
        )
    if (
        /STD3300_STANDARD_REPLACE_STALE|semantic base SHA drift|base item count drift|duplicate match drift|semantic route config differs|semantic route #\d+ does not exist|preserves routeTypeId|preserves measureRoute\.name/iu.test(
            message,
        )
    )
        throw new Std3300StaleError(
            'Сохранённая версия маршрута изменилась. Обновите его и повторите изменение.',
            {cause: error},
        )
    if (/referenced by diagnosis_route|используется диагностическим маршрутом/iu.test(message))
        throw new Error(
            'Маршрут или функция используется в расчётном маршруте. Удаление отменено.',
            {cause: error},
        )
    if (/db not connected/iu.test(message))
        throw new Error('Не удалось сохранить изменения. Маршрут остался прежним.', {cause: error})
    if (
        /requires deployed|unsupported routeContractVersion|unknown method|standardReplacementContractVersion/iu.test(
            message,
        )
    )
        throw new Error('Эта операция с маршрутами СТД-3300 пока недоступна.', {
            cause: error,
        })
    if (/STD3300|ROUTE48_UNKNOWN_CONFIG_KEYS/iu.test(message))
        throw new Error(
            'Не удалось изменить маршрут СТД-3300. Проверьте параметры функции и актуальность маршрута.',
            {cause: error},
        )
}

/** Записывает семантическое определение СТД-3300 v5 и подтверждает результат повторным чтением. */
export const std3300EditorRepository = {
    async supportsStandardReplacement() {
        return diezApi.request(
            {iface: apiIfaces.hub, method: apiMethods.getStd3300FrontendCapabilities, data: {}},
            (data) => {
                const capabilities = routeObjectSchema.safeParse(data)
                const editor = routeObjectSchema.safeParse(capabilities.data?.editorCapabilities)
                return editor.data?.semanticRouteStandardReplaceContractVersion === 1
            },
        )
    },

    async plan(base: MeasureRoute, command: Std3300FunctionCommand) {
        deviceExtension(
            base,
            command.action === 'replace-standard' && command.scope.kind === 'route',
        )
        return buildStd3300FunctionPlan(base, command)
    },

    async apply(
        plan: Std3300FunctionPlan,
        isCurrentSession: () => boolean = () => true,
    ): Promise<VerifiedResult> {
        const base = plan.base
        const current = await readRoute(base.uid, base.id, isCurrentSession)
        if (!isCurrentSession()) throw new Error('Рабочая сессия завершилась.')
        if (!current || fingerprint(current.raw) !== fingerprint(base.raw))
            throw new Std3300StaleError(
                'Сохранённая версия маршрута изменилась. Обновите его и повторите изменение.',
            )

        let acknowledgedIds: Record<string, number> | null = null
        let acknowledgementVerified = false
        try {
            const response = await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.putMeasureRoute,
                    data: {
                        uid: base.uid,
                        routeContractVersion: 5,
                        ...plan.operation,
                        measureRoute: {
                            id: base.id,
                            uid: base.uid,
                            routeTypeId: base.routeTypeId,
                            ...(plan.command.action === 'add' || plan.command.action === 'add-group'
                                ? {}
                                : {name: base.raw.name ?? ''}),
                            ...(plan.command.action === 'replace-standard'
                                ? {
                                      deviceExtension: {
                                          ...deviceExtension(
                                              base,
                                              plan.command.scope.kind === 'route',
                                          ),
                                          standardReplacementContractVersion: 1,
                                      },
                                      targetDeviceTypeCode:
                                          plan.command.scope.kind === 'route'
                                              ? 18
                                              : base.raw.targetDeviceTypeCode,
                                      items: plan.items.filter(({id}) => id > 0),
                                  }
                                : {deviceExtension: deviceExtension(base), items: plan.items}),
                        },
                    },
                },
                (data) => parseSchema(routeObjectSchema, data),
                {isCurrent: isCurrentSession},
            )
            acknowledgedIds = getAcknowledgedItemIds(response, plan)
            acknowledgementVerified = true
        } catch (error) {
            rejectKnownWriteError(error)
            if (plan.routeRemovalOnEmpty)
                console.warn(
                    '[Маршруты] Подтверждение сохранности диагностической истории после удаления V5 недоступно.',
                    error,
                )
        }
        try {
            if (!isCurrentSession()) throw new RequestContextChangedError()
            const result = verifyReadback(
                plan,
                await readRoute(base.uid, base.id, isCurrentSession),
                acknowledgedIds,
            )
            return plan.routeRemovalOnEmpty && !acknowledgementVerified
                ? {...result, historyUnconfirmed: true}
                : result
        } catch (error) {
            if (plan.routeRemovalOnEmpty)
                console.warn(
                    '[Маршруты] Не удалось подтвердить удаление V5 повторным чтением.',
                    error,
                )
            throw new Std3300UncertainError(plan, {cause: error})
        }
    },

    async reconcile(plan: Std3300FunctionPlan, current?: () => boolean): Promise<VerifiedResult> {
        let read: MeasureRoute | null | undefined
        try {
            read = await readRoute(plan.base.uid, plan.base.id, current)
            const result = verifyReadback(plan, read, null)
            if (plan.routeRemovalOnEmpty)
                console.warn(
                    '[Маршруты] V5: повторное чтение подтверждает отсутствие активного маршрута, но не сохранность диагностических связей.',
                )
            return plan.routeRemovalOnEmpty ? {...result, historyUnconfirmed: true} : result
        } catch (error) {
            if (plan.command.action === 'replace-standard' && read !== undefined)
                throw new RouteCopyVerificationMismatch(read ?? undefined)
            throw new Std3300UncertainError(plan, {cause: error})
        }
    },
}
