import {z} from 'zod'

import {apiIfaces, diezApi} from '@/shared/api'
import {calculationStandardMethods} from '@/shared/api/api-methods'
import {parseSchema} from '@/shared/lib/validation'

import {readDiagnosticRoutes} from '../../../api/routes-repository'
import {
    calculationStandardFamily,
    type CalculationStandardFamily,
} from '../model/calculation-standard-family'

/** Создаёт стандарт DiesSP на сервере и перечитывает его собственные расчётные функции. */
export async function createStd500Calculation(
    uid: number,
    measureRouteId: number,
    diagnosticRouteId?: number,
    family: CalculationStandardFamily = 'STD500',
    isCurrent?: () => boolean,
) {
    const receipt = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: calculationStandardMethods[family].create,
            data: {uid, measureRouteId, ...(diagnosticRouteId && {diagnosticRouteId})},
        },
        (value) =>
            parseSchema(
                z.object({
                    uid: z.literal(uid),
                    measureRouteId: z.literal(measureRouteId),
                    diagnosticRouteId: diagnosticRouteId
                        ? z.literal(diagnosticRouteId)
                        : z.int().positive(),
                    created: z.boolean(),
                }),
                value,
            ),
        {isCurrent},
    )
    const rows = await readDiagnosticRoutes(uid, [receipt.diagnosticRouteId], isCurrent)
    const route = rows.find((row) => row.id === receipt.diagnosticRouteId)
    if (
        !route?.items.length ||
        route.raw.measureRouteId !== measureRouteId ||
        (receipt.created && calculationStandardFamily(route.raw) !== family)
    )
        throw new Error('Не удалось подтвердить состав расчётного маршрута после создания.')
    return {route, created: receipt.created}
}
