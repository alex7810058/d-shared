import {z} from 'zod'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {parseRoutes} from '../../../api/parsers'
import {routeObjectSchema} from '../../../api/schemas'
import type {MeasureRoute, JsonObject, RouteItem} from '../../../model/types'
import {fingerprint, unwrap} from '../../../utils/utils'
import {serializeStd3300Json, std3300RevisionSha256} from '../utils/std3300-revision'

type CopyItem = {id: number; enabled: boolean; sortOrder: number; measurementConfig: JsonObject}
export interface Std3300WorkingBasePlan {
    target: MeasureRoute
    source: MeasureRoute
    items: CopyItem[]
    contract: {
        contractVersion: 2
        sourceUid: number
        sourceMeasureRouteId: number
        expectedTargetSemanticSha256: string
        expectedSourceSemanticSha256: string
        expectedSourceItemCount: number
        expectedTargetLegacyNumFulcrums: number
        outOfRangeSourceFulcrums: number[]
        outOfRangeConfirmed: boolean
    }
}

/** Неопределённый результат замены требует проверки чтением. */
export class Std3300WorkingBaseUncertainError extends Error {}

function wire(item: RouteItem): CopyItem {
    return {
        id: item.id,
        enabled: item.enabled,
        sortOrder: item.sortOrder,
        measurementConfig: parseSchema(routeObjectSchema, item.raw.measurementConfig),
    }
}
function sourceOrder(source: MeasureRoute) {
    const ord: Record<string, number> = {Vert: 1, Horz: 2, Axial: 4}
    return source.items
        .map((item, index) => {
            const config = wire(item)
            const parsed = unwrap(config.measurementConfig)
            const no = Number(parsed?.body.fulcrumNo)
            const direction = ord[String(parsed?.body.direction)]
            if (!parsed || !Number.isInteger(no) || no < 1 || no > 1000 || !direction)
                throw new Error(
                    'Маршрут источника содержит неподдерживаемую опору или направление.',
                )
            return {config, no, direction, index}
        })
        .sort((a, b) => a.no - b.no || a.direction - b.direction || a.index - b.index)
}
function extension(target: MeasureRoute) {
    const ext = target.raw.deviceExtension
    if (
        target.raw.deviceSnapshot ||
        ext?.kind !== 'STD3300' ||
        ext.contractVersion !== 1 ||
        !ext.config
    )
        throw new Error('Замена состава этого маршрута СТД-3300 недоступна.')
    return {kind: ext.kind, contractVersion: ext.contractVersion, config: ext.config}
}
function header(target: MeasureRoute) {
    return {
        id: target.id,
        uid: target.uid,
        routeTypeId: target.routeTypeId,
        name: target.raw.name ?? '',
        deviceSnapshot: target.raw.deviceSnapshot ?? null,
        targetDeviceTypeCode: target.raw.targetDeviceTypeCode ?? null,
        deviceExtension: extension(target),
    }
}

/** Читает исходные определения и выполняет замену по контракту рабочей базы v2. */
export const std3300WorkingBase = {
    async read(uid: number, id?: number) {
        return diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.getMeasureRoutes,
                data: {uid, routeContractVersion: 5, ...(id === undefined ? {} : {ids: [id]})},
            },
            (data) => {
                const rows = parseRoutes(data, uid)
                if (id !== undefined && (rows.length !== 1 || rows[0]!.id !== id))
                    throw new Error('Не удалось получить выбранный маршрут.')
                return rows
            },
        )
    },
    async prepare(
        shown: MeasureRoute,
        sourceUid: number,
        sourceId: number,
    ): Promise<Std3300WorkingBasePlan> {
        const [[target], [source], count] = await Promise.all([
            std3300WorkingBase.read(shown.uid, shown.id),
            std3300WorkingBase.read(sourceUid, sourceId),
            diezApi
                .request(
                    {
                        iface: apiIfaces.hub,
                        method: apiMethods.getDiagnosticConcreteUnitConfiguration,
                        data: {uid: shown.uid},
                    },
                    (data) => {
                        const envelope = parseSchema(
                            z.object({
                                uid: z.literal(shown.uid),
                                format: z.literal('legacy-dies-concrete-unit-configuration'),
                                schemaVersion: z.literal(1),
                                configurationJson: z.string(),
                            }),
                            data,
                        )
                        const config = parseSchema(
                            z.object({legacyNumFulcrums: z.int().nonnegative()}),
                            JSON.parse(envelope.configurationJson),
                        )
                        return config.legacyNumFulcrums
                    },
                )
                .catch((cause: unknown) => {
                    throw new Error(
                        'Не удалось определить число опор агрегата. Загрузка из рабочей базы пока недоступна.',
                        {cause},
                    )
                }),
        ])
        if (!target || !source || fingerprint(target.raw) !== fingerprint(shown.raw))
            throw new Error('Сохранённая версия маршрута изменилась. Обновите его перед заменой.')
        extension(target)
        const ordered = sourceOrder(source)
        if (!ordered.length) throw new Error('Маршрут источника пуст. Замена не выполняется.')
        const targetText = target.items
            .map(wire)
            .sort((a, b) => a.id - b.id)
            .map(
                (item) =>
                    `${item.id}|${item.enabled ? '1' : '0'}|${item.sortOrder}|${serializeStd3300Json(item.measurementConfig)}`,
            )
            .join('\n')
        return {
            target,
            source,
            items: ordered.map(({config}, sortOrder) => ({
                ...config,
                id: -sortOrder - 1,
                sortOrder,
            })),
            contract: {
                contractVersion: 2,
                sourceUid,
                sourceMeasureRouteId: sourceId,
                expectedTargetSemanticSha256: std3300RevisionSha256(targetText),
                expectedSourceSemanticSha256: std3300RevisionSha256(
                    ordered
                        .map(
                            ({config}) =>
                                `${config.enabled ? '1' : '0'}|${serializeStd3300Json(config.measurementConfig)}`,
                        )
                        .join('\n'),
                ),
                expectedSourceItemCount: ordered.length,
                expectedTargetLegacyNumFulcrums: count,
                outOfRangeSourceFulcrums: [
                    ...new Set(ordered.map(({no}) => no).filter((no) => no > count)),
                ].sort((a, b) => a - b),
                outOfRangeConfirmed: false,
            },
        }
    },
    async verify(plan: Std3300WorkingBasePlan) {
        try {
            const [saved] = await std3300WorkingBase.read(plan.target.uid, plan.target.id)
            if (
                !saved ||
                fingerprint(header(saved)) !== fingerprint(header(plan.target)) ||
                saved.items.length !== plan.items.length
            )
                throw new Error('Не совпадает заголовок или состав.')
            const previousIds = new Set(plan.target.items.map(({id}) => id))
            for (const [index, item] of saved.items.entries()) {
                const expected = plan.items[index]!
                if (
                    previousIds.has(item.id) ||
                    item.enabled !== expected.enabled ||
                    item.sortOrder !== index ||
                    fingerprint(item.raw.measurementConfig) !==
                        fingerprint(expected.measurementConfig)
                )
                    throw new Error('Состав отличается от источника.')
            }
            return saved
        } catch (cause) {
            throw new Std3300WorkingBaseUncertainError(
                'Результат замены не подтверждён. Проверьте сохранение перед повторной записью.',
                {cause},
            )
        }
    },
    async apply(plan: Std3300WorkingBasePlan, outOfRangeConfirmed: boolean, current = () => true) {
        if (!current()) throw new Error('Рабочая сессия завершилась.')
        if (plan.contract.outOfRangeSourceFulcrums.length > 0 && !outOfRangeConfirmed)
            throw new Error('Подтвердите загрузку функций отсутствующих опор.')
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.putMeasureRoute,
                    data: {
                        uid: plan.target.uid,
                        routeContractVersion: 5,
                        std3300SemanticRouteWorkingBaseReplace: {
                            ...plan.contract,
                            outOfRangeConfirmed:
                                plan.contract.outOfRangeSourceFulcrums.length > 0 &&
                                outOfRangeConfirmed,
                        },
                        measureRoute: {
                            id: plan.target.id,
                            uid: plan.target.uid,
                            routeTypeId: plan.target.routeTypeId,
                            name: plan.target.raw.name ?? '',
                            deviceExtension: extension(plan.target),
                            items: plan.items,
                        },
                    },
                },
                (data) => data,
            )
        } catch (cause) {
            if (cause instanceof ApiResponseError) {
                const reason = /drift|changed|differs/iu.test(cause.message)
                    ? 'Источник или текущий маршрут изменился. Подготовьте замену заново.'
                    : /diagnosis|диагностическим/iu.test(cause.message)
                      ? 'Функции используются расчётным маршрутом. Состав маршрута не изменён.'
                      : 'Не удалось загрузить маршрут из рабочей базы.'
                throw new Error(reason, {cause})
            }
        }
        return std3300WorkingBase.verify(plan)
    },
}
