import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    RequestContextChangedError,
} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {MeasureRoute} from '../model/types'
import {fingerprint} from '../utils/utils'
import {parseRoutes} from './parsers'
import {routeObjectSchema} from './schemas'

export type EmptyRouteTarget = 16 | 18 | 21 | 22
export interface EmptyRouteDevicePlan {
    kind: 'empty-header'
    base: MeasureRoute
    targetDeviceTypeCode: EmptyRouteTarget
}

/** Требует сверки сохранения заголовка без повторной записи. */
export class EmptyRouteDeviceUncertainError extends Error {}

async function read(base: MeasureRoute, isCurrent?: () => boolean) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.getMeasureRoutes,
            data: {uid: base.uid, ids: [base.id], routeContractVersion: 5},
        },
        (data) => {
            const rows = parseRoutes(data, base.uid)
            if (rows.length !== 1 || rows[0]!.id !== base.id)
                throw new Error('Не удалось получить выбранный маршрут.')
            return rows[0]!
        },
        {isCurrent},
    )
}

/** Меняет прибор существующего пустого определения через G1 и сохраняет его ID. */
export const emptyRouteDeviceRepository = {
    async prepare(
        base: MeasureRoute,
        targetDeviceTypeCode: EmptyRouteTarget,
        isCurrent?: () => boolean,
    ): Promise<EmptyRouteDevicePlan> {
        if (base.id <= 0 || base.items.length || base.raw.deviceSnapshot)
            throw new Error(
                'Сменить прибор заголовка можно только у сохранённого пустого маршрута без приборного снимка.',
            )
        const fresh = await read(base, isCurrent)
        if (fingerprint(fresh.raw) !== fingerprint(base.raw))
            throw new Error('Сохранённая версия маршрута изменилась. Обновите данные.')
        return {kind: 'empty-header', base: fresh, targetDeviceTypeCode}
    },
    async reconcile(plan: EmptyRouteDevicePlan, isCurrent?: () => boolean) {
        try {
            const saved = await read(plan.base, isCurrent)
            const expected = {...plan.base.raw, targetDeviceTypeCode: plan.targetDeviceTypeCode}
            if (saved.items.length || fingerprint(saved.raw) !== fingerprint(expected))
                throw new Error('Сохранённый заголовок отличается от ожидаемого.')
            return saved
        } catch (cause) {
            throw new EmptyRouteDeviceUncertainError(
                'Не удалось подтвердить смену прибора пустого маршрута. Проверьте сохранение.',
                {cause},
            )
        }
    },
    async apply(plan: EmptyRouteDevicePlan, current = () => true) {
        const fresh = await read(plan.base, current)
        if (!current()) throw new RequestContextChangedError()
        if (fingerprint(fresh.raw) !== fingerprint(plan.base.raw))
            throw new Error(
                'Сохранённая версия маршрута изменилась. Подготовьте смену прибора заново.',
            )
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.saveEmptyMeasureRouteHeader,
                    data: {
                        uid: plan.base.uid,
                        measureRoute: {
                            id: plan.base.id,
                            uid: plan.base.uid,
                            routeTypeId: plan.base.routeTypeId,
                            name: plan.base.raw.name ?? '',
                            targetDeviceTypeCode: plan.targetDeviceTypeCode,
                            items: [],
                        },
                    },
                },
                (data) => parseSchema(routeObjectSchema, data),
                {isCurrent: current},
            )
        } catch (cause) {
            if (cause instanceof RequestContextChangedError) throw cause
            if (
                cause instanceof ApiResponseError &&
                /^saveEmptyMeasureRouteHeader: (existing route does not belong to uid|route contains items; use putMeasureRoute)\.$/u.test(
                    cause.message,
                )
            )
                throw new Error('Маршрут изменился. Проверьте, что в нём ещё нет функций.', {cause})
        }
        return emptyRouteDeviceRepository.reconcile(plan, current)
    },
}
