import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {readDiagnosticRoutes} from '../../../api/routes-repository'
import {
    calculationStandardFamily,
    calculationStandardFamilySchema,
    calculationStandardRevision,
    type CalculationStandardFamily,
} from '../model/calculation-standard-family'

export type CalculationStandardReplacement = {
    uid: number
    measureRouteId: number
    diagnosticRouteId: number
    expectedRevision: string
}

/** Заменяет подтверждённый стандарт и проверяет новый состав контрольным чтением. */
export async function replaceCalculationStandard(
    target: CalculationStandardReplacement,
    family: CalculationStandardFamily,
    isCurrent: () => boolean,
) {
    const {uid, measureRouteId, diagnosticRouteId, expectedRevision} = target
    const result = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.replaceStandardCalculationRoute,
            data: target,
        },
        (value) =>
            parseSchema(
                z.object({
                    uid: z.literal(uid),
                    measureRouteId: z.literal(measureRouteId),
                    diagnosticRouteId: z.literal(diagnosticRouteId),
                    replaced: z.literal(true),
                    replacementFamily: calculationStandardFamilySchema.optional(),
                }),
                value,
            ),
        {isCurrent},
    )
    const rows = await readDiagnosticRoutes(uid, [diagnosticRouteId], isCurrent)
    const route = rows.find((row) => row.id === diagnosticRouteId)
    const revision = calculationStandardRevision(route?.raw)
    if (
        !route?.items.length ||
        route.raw.measureRouteId !== measureRouteId ||
        calculationStandardFamily(route.raw) !== (result.replacementFamily ?? family) ||
        !revision ||
        revision === expectedRevision
    )
        throw new Error('Не удалось подтвердить состав расчётного маршрута после замены.')
    return route
}
