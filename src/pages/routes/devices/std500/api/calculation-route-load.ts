import {z} from 'zod'

import {functionConfigFieldsSchema} from '@/entities/route'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {calculationRouteDirections} from '../../../model/editor-mutation'
import {fingerprint} from '../../../utils/utils'
import type {CalculationFulcrumTarget} from './calculation-standard-fulcrum'

const sourceSchema = z.discriminatedUnion('kind', [
    z.object({kind: z.literal('working'), uid: z.int().positive()}),
    z.object({kind: z.literal('etalon'), etalonId: z.int().positive()}),
])
const loadSchema = z.object({
    source: sourceSchema,
    planRevision: z
        .string()
        .regex(/^[a-f0-9]{64}$/i)
        .transform((value) => value.toUpperCase()),
    outOfRangeFulcrums: z.array(z.int().positive()),
    items: z
        .array(
            z.object({
                diagnosisConfig: z.strictObject({
                    standard: functionConfigFieldsSchema.extend({
                        fulcrumNo: z.int().positive(),
                        direction: z.enum(calculationRouteDirections),
                    }),
                }),
            }),
        )
        .min(1),
})

export type CalculationRouteLoadSource = z.infer<typeof sourceSchema>
export type CalculationRouteLoadPlan = z.infer<typeof loadSchema>

/** Читает расчётный состав источника и проверяет адрес назначения предпросмотра. */
export async function previewCalculationRouteLoad(
    target: CalculationFulcrumTarget,
    source: CalculationRouteLoadSource,
    isCurrent: () => boolean,
) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.previewCalculationRouteLoad,
            data: {...target, source},
        },
        (value) => {
            const preview = parseSchema(
                loadSchema.extend({
                    uid: z.literal(target.uid),
                    measureRouteId: z.literal(target.measureRouteId),
                    diagnosticRouteId: z.literal(target.diagnosticRouteId),
                }),
                value,
            )
            const {items, planRevision, outOfRangeFulcrums} = preview
            const itemFulcrums = new Set(
                items.map(({diagnosisConfig}) => diagnosisConfig.standard.fulcrumNo),
            )
            if (
                fingerprint(preview.source) !== fingerprint(source) ||
                outOfRangeFulcrums.some(
                    (number, index) =>
                        !itemFulcrums.has(number) ||
                        (index > 0 && number <= outOfRangeFulcrums[index - 1]!),
                )
            )
                throw new Error('Не удалось проверить источник расчётного маршрута.')
            return {source, items, planRevision, outOfRangeFulcrums}
        },
        {isCurrent},
    )
}
