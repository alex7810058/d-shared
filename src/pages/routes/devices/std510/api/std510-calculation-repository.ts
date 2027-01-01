import {z} from 'zod'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {readDiagnosticRoutes, routesRepository} from '../../../api/routes-repository'
import {
    matchesCalculation,
    validateCalculationSources,
    type CalculationDraft,
} from '../model/std510-calculation'

const capabilitiesSchema = z.object({
    preserveLegacyCalculationRouteName: z.boolean().optional(),
    diagnosticRouteEditor: z.object({
        routeContractVersion: z.literal(5),
        updateSupported: z.literal(true),
        measureRouteWritePerformed: z.literal(false),
        deviceIoSupported: z.literal(false),
    }),
})
const receiptSchema = z.object({
    success: z.literal(true),
    routeContractVersion: z.literal(5),
    diagnosticRoutesSaved: z.literal(1),
    measureRoutesSaved: z.literal(0),
    measureRouteItemsSaved: z.literal(0),
    measureRouteItemsDeleted: z.literal(0),
})
const routeChangedMessage = 'Сохранённая версия маршрута изменилась. Откройте его заново.'

/** Проверяет наличие публичного редактора расчётных маршрутов V5. */
export function getStd510CalculationCapabilities(isCurrent?: () => boolean) {
    return diezApi.request(
        {iface: apiIfaces.diaes, method: apiMethods.getCapabilities, data: {}},
        (data) => {
            const capabilities = capabilitiesSchema.safeParse(data)
            return {
                editable: capabilities.success,
                preserveName: capabilities.data?.preserveLegacyCalculationRouteName === true,
            }
        },
        {isCurrent},
    )
}

export class CalculationNamePreservationUnavailable extends Error {
    constructor() {
        super('Для сохранения расчёта с этим названием нужно обновить API.')
    }
}

export class CalculationSaveUnconfirmed extends Error {
    constructor() {
        super('Пока не удалось подтвердить сохранение расчётного маршрута.')
    }
}

/** Сохраняет полный состав и сверяет все поля повторным чтением, включая сбои связи. */
export async function saveStd510CalculationRoute(
    draft: CalculationDraft,
    base: CalculationDraft,
    isCurrent: () => boolean,
    checkPreviousSave = false,
) {
    const {uid} = draft
    const before = await readDiagnosticRoutes(uid, undefined, isCurrent)
    const current = before.find((route) => route.id === base.id)
    if (checkPreviousSave && current && matchesCalculation(current, draft)) return current
    if (!current || !matchesCalculation(current, base)) {
        throw new Error(routeChangedMessage)
    }
    if (!draft.name || draft.name !== draft.name.trim()) {
        const {preserveName} = await getStd510CalculationCapabilities(isCurrent)
        if (!preserveName) throw new CalculationNamePreservationUnavailable()
    }
    const itemIds = new Set(draft.items.map((item) => item.id))
    if (
        before.some(
            (route) => route.id !== draft.id && route.items.some((item) => itemIds.has(item.id)),
        )
    ) {
        throw new Error(
            'Одна из измерительных функций уже используется в другом расчётном маршруте.',
        )
    }
    validateCalculationSources(draft, await routesRepository.getRoutes(uid, isCurrent))
    try {
        await diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.putDiagnosticRouteBundle,
                data: {
                    uid,
                    routeContractVersion: 5,
                    diagnosticRoute: draft,
                    ...(base.items.length > 0 && {
                        expectedDiagnosticItems: base.items,
                        expectedDiagnosticRouteName: base.name,
                    }),
                },
            },
            (data) =>
                parseSchema(
                    receiptSchema.extend({
                        uid: z.literal(uid),
                        measureRouteId: z.literal(draft.measureRouteId),
                        diagnosticRouteId: z.literal(draft.id),
                        diagnosticRouteItemsSaved: z.literal(draft.items.length),
                        diagnosisConfigItemsSaved: z.literal(draft.items.length),
                    }),
                    data,
                ),
            {isCurrent},
        )
    } catch (error) {
        if (
            error instanceof ApiResponseError &&
            /ROUTE_UPDATE_(?:(?:ITEMS|NAME)_CHANGED|REQUIRES_CURRENT_MEASURE_ROUTE)/.test(
                error.message,
            )
        )
            throw new Error(routeChangedMessage)
        if (error instanceof ApiResponseError || !isCurrent()) throw error
    }
    const routes = await readDiagnosticRoutes(uid, [draft.id], isCurrent).catch(() => {
        throw new CalculationSaveUnconfirmed()
    })
    const matched = routes.find(
        (route) => route.id === draft.id && matchesCalculation(route, draft),
    )
    if (!matched) throw new CalculationSaveUnconfirmed()
    return matched
}
