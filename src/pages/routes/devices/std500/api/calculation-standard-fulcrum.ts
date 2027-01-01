import {z} from 'zod'

import {functionConfigFieldsSchema} from '@/entities/route'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {readDiagnosticRoutes} from '../../../api/routes-repository'
import {calculationRouteDirections} from '../../../model/editor-mutation'
import {routeItemInGroup} from '../../../utils/route-tree-actions'
import {fingerprint} from '../../../utils/utils'
import {
    calculationStandardFamily,
    calculationStandardRevision,
    type CalculationStandardFamily,
} from '../model/calculation-standard-family'
import {
    calculationFulcrumGroup,
    previewCalculationFulcrumItems,
} from '../utils/calculation-fulcrum-draft'
import type {CalculationRouteLoadPlan} from './calculation-route-load'

export type CalculationFulcrumTarget = {
    uid: number
    measureRouteId: number
    diagnosticRouteId: number | null
    expectedRevision: string | null
    calculationFamily: CalculationStandardFamily
}

const calculationDirectionSchema = z.enum(calculationRouteDirections)
const scopeSchema = z.object({
    fulcrumNo: z.number().int().min(1).max(1000),
    direction: calculationDirectionSchema.optional(),
})
const configSchema = z.strictObject({
    standard: functionConfigFieldsSchema.extend({
        fulcrumNo: z.number().int().min(1).max(1000),
        direction: calculationDirectionSchema,
    }),
})
const calculationBranchItemsSchema = z.array(z.object({diagnosisConfig: configSchema})).min(1)
const sourceConfigsSchema = z.array(configSchema).min(1)
const planSchema = scopeSchema.extend({
    planRevision: z
        .string()
        .regex(/^[a-f0-9]{64}$/i)
        .transform((value) => value.toUpperCase()),
    items: calculationBranchItemsSchema,
})

export type CalculationFulcrumPlan = z.infer<typeof planSchema>
export type CalculationFulcrumScope = z.infer<typeof scopeSchema>
export type CalculationSourceConfigs = z.infer<typeof sourceConfigsSchema>
export type CalculationFulcrumOperation = CalculationFulcrumScope & {
    sourceConfigs?: CalculationSourceConfigs
}
export type CalculationFulcrumDraftPlan = CalculationFulcrumPlan & CalculationFulcrumOperation

/** Удерживает только конфигурации функций ветки без идентификаторов и связей с измерениями. */
export function copyCalculationSourceConfigs(configs: unknown) {
    return sourceConfigsSchema.safeParse(configs).data
}

/** Формирует набор функций опоры или одного её направления без изменения маршрута. */
export async function previewCalculationStandardFulcrum(
    target: CalculationFulcrumTarget,
    scope: CalculationFulcrumOperation,
    isCurrent: () => boolean,
) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.previewCalculationStandardFulcrum,
            data: {...target, ...scope},
        },
        (value) => {
            const plan = parseSchema(
                planSchema.extend({
                    uid: z.literal(target.uid),
                    measureRouteId: z.literal(target.measureRouteId),
                    diagnosticRouteId: z.literal(target.diagnosticRouteId),
                    fulcrumNo: z.literal(scope.fulcrumNo),
                    direction:
                        scope.direction === undefined
                            ? z.undefined().optional()
                            : z.literal(scope.direction),
                }),
                value,
            )
            if (
                plan.items.some(
                    ({diagnosisConfig: {standard}}) =>
                        standard.fulcrumNo !== scope.fulcrumNo ||
                        (scope.direction !== undefined && standard.direction !== scope.direction),
                )
            )
                throw new Error('В стандартный набор попали функции вне выбранной ветки.')
            return {...scope, planRevision: plan.planRevision, items: plan.items}
        },
        {isCurrent},
    )
}

/** Сохраняет подтверждённые наборы одной операцией и сверяет их с составом после записи. */
export async function saveCalculationStandardFulcrums(
    target: CalculationFulcrumTarget,
    plans: readonly CalculationFulcrumDraftPlan[],
    isCurrent: () => boolean,
    routeLoad?: CalculationRouteLoadPlan,
) {
    const receipt = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.saveCalculationStandardFulcrums,
            data: {
                ...target,
                ...(routeLoad && {
                    routeLoad: {
                        source: routeLoad.source,
                        expectedPlanRevision: routeLoad.planRevision,
                        ...(routeLoad.outOfRangeFulcrums.length && {allowOutOfRange: true}),
                    },
                }),
                fulcrums: plans.map(({fulcrumNo, direction, sourceConfigs, planRevision}) => ({
                    fulcrumNo,
                    ...(direction && {direction}),
                    ...(sourceConfigs && {sourceConfigs}),
                    expectedPlanRevision: planRevision,
                })),
            },
        },
        (value) =>
            parseSchema(
                z.object({
                    uid: z.literal(target.uid),
                    measureRouteId: z.literal(target.measureRouteId),
                    diagnosticRouteId:
                        target.diagnosticRouteId === null
                            ? z.number().int().positive()
                            : z.literal(target.diagnosticRouteId),
                    saved: z.literal(true),
                }),
                value,
            ),
        {isCurrent},
    )
    const rows = await readDiagnosticRoutes(target.uid, [receipt.diagnosticRouteId], isCurrent)
    const saved = rows.find(({id}) => id === receipt.diagnosticRouteId)
    const revision = calculationStandardRevision(saved?.raw)
    const groups = plans.map(calculationFulcrumGroup)
    const expected = previewCalculationFulcrumItems([], plans, routeLoad?.items)
        .map(({measurementConfig}) => fingerprint(measurementConfig))
        .sort()
    const actual = saved?.items
        .filter((item) => routeLoad || groups.some((group) => routeItemInGroup(item, group)))
        .map(({measurementConfig}) => fingerprint(measurementConfig))
        .sort()
    if (
        !saved ||
        saved.raw.measureRouteId !== target.measureRouteId ||
        calculationStandardFamily(saved.raw) !== target.calculationFamily ||
        !revision ||
        revision === target.expectedRevision ||
        fingerprint(expected) !== fingerprint(actual)
    )
        throw new Error('Не удалось подтвердить сохранение стандартных наборов опор.')
    return saved
}
