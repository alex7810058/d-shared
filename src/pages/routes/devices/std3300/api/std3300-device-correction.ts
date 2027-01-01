import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {parseRoutes} from '../../../api/parsers'
import {routeObjectSchema} from '../../../api/schemas'
import type {MeasureRoute} from '../../../model/types'
import {fingerprint} from '../../../utils/utils'
import {planStd3300Correction, type Std3300CorrectionPlan} from '../model/std3300-device-correction'
import {std3300WireItems} from '../model/std3300-edit'

/** Требует сверки чтением после неподтверждённой записи коррекции. */
export class Std3300CorrectionUncertainError extends Error {}

async function read(base: MeasureRoute) {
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
    )
}
function header(route: MeasureRoute) {
    return {
        id: route.id,
        uid: route.uid,
        routeTypeId: route.routeTypeId,
        name: route.raw.name ?? '',
        target: route.raw.targetDeviceTypeCode ?? null,
        snapshot: route.raw.deviceSnapshot ?? null,
        extension: route.raw.deviceExtension?.config,
    }
}

/** Сохраняет семантическую коррекцию СТД-3300 и сверяет каждую оставшуюся функцию. */
export const std3300DeviceCorrection = {
    async prepare(shown: MeasureRoute) {
        const current = await read(shown)
        if (fingerprint(current.raw) !== fingerprint(shown.raw))
            throw new Error(
                'Сохранённая версия маршрута изменилась. Обновите его перед коррекцией.',
            )
        return planStd3300Correction(current)
    },
    async verify(plan: Std3300CorrectionPlan) {
        try {
            const saved = await read(plan.base)
            if (
                fingerprint(header(saved)) !== fingerprint(header(plan.base)) ||
                fingerprint(std3300WireItems(saved)) !== fingerprint(plan.items)
            )
                throw new Error('Сохранённые настройки отличаются от запланированных.')
            return saved
        } catch (cause) {
            throw new Std3300CorrectionUncertainError(
                'Результат коррекции не подтверждён. Проверьте сохранение перед повторной записью.',
                {cause},
            )
        }
    },
    async apply(plan: Std3300CorrectionPlan, current = () => true) {
        if (!current()) throw new Error('Рабочая сессия завершилась.')
        const extension = plan.base.raw.deviceExtension!
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.putMeasureRoute,
                    data: {
                        uid: plan.base.uid,
                        routeContractVersion: 5,
                        std3300SemanticRouteDeviceTypeCorrection: {
                            ...plan.contract,
                            deviceTypeConfirmed: plan.contract.confirmationRequired,
                        },
                        measureRoute: {
                            id: plan.base.id,
                            uid: plan.base.uid,
                            routeTypeId: plan.base.routeTypeId,
                            name: plan.base.raw.name ?? '',
                            deviceExtension: {
                                kind: 'STD3300',
                                contractVersion: 1,
                                config: extension.config!,
                            },
                            items: plan.items,
                        },
                    },
                },
                (data) => parseSchema(routeObjectSchema, data),
            )
        } catch (cause) {
            if (cause instanceof ApiResponseError) {
                const message = /drift|changed|differs/iu.test(cause.message)
                    ? 'Маршрут изменился. Подготовьте коррекцию заново.'
                    : /referenced|diagnosis|диагностическим/iu.test(cause.message)
                      ? 'Удаляемые функции используются расчётным маршрутом. Коррекция не выполнена.'
                      : 'Не удалось выполнить коррекцию СТД-3300. Проверьте исходные приборные параметры.'
                throw new Error(message, {cause})
            }
        }
        return std3300DeviceCorrection.verify(plan)
    },
}
