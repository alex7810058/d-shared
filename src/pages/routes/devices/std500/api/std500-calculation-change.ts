import {z} from 'zod'

import {measurementConfigSchema} from '@/entities/route'
import {apiIfaces, diezApi} from '@/shared/api'
import {calculationStandardMethods} from '@/shared/api/api-methods'
import {parseSchema} from '@/shared/lib/validation'

import {readDiagnosticRoutes, routesRepository} from '../../../api/routes-repository'
import type {EditorConfig} from '../../../model/editor-config'
import type {MeasureRoute} from '../../../model/types'
import {fingerprint} from '../../../utils/utils'
import {calculationStandardFamily} from '../model/calculation-standard-family'

export type CoverageDecision = 'check' | 'unbound' | 'addSignal'

export interface CalculationChange {
    uid: number
    measureRouteId: number
    diagnosticRouteId: number
    itemId: number
    expectedDiagnosisConfig: EditorConfig
    diagnosisConfig: EditorConfig | null
}

export type CalculationTarget = Pick<
    CalculationChange,
    'uid' | 'measureRouteId' | 'diagnosticRouteId'
>
type CalculationDeletion = Pick<CalculationChange, 'itemId' | 'expectedDiagnosisConfig'> & {
    diagnosisConfig: null
}

function matchesStd500CalculationTarget(route: MeasureRoute, target: CalculationTarget) {
    return (
        calculationStandardFamily(route.raw) === 'STD500' &&
        route.raw.measureRouteId === target.measureRouteId
    )
}

/** Удаляет функции СТД-500 одной операцией и сверяет состояние маршрута контрольным чтением. */
export async function saveStd500CalculationDeletions(
    target: CalculationTarget,
    changes: CalculationDeletion[],
    isCurrent: () => boolean,
    recovery?: {coversBaseline: boolean},
) {
    async function readRoute() {
        const routes = await readDiagnosticRoutes(target.uid, [target.diagnosticRouteId], isCurrent)
        return routes.find(({id}) => id === target.diagnosticRouteId)
    }

    if (recovery) {
        const route = await readRoute()
        if (!route && recovery.coversBaseline) return {status: 'complete' as const, route}
        if (!route || !matchesStd500CalculationTarget(route, target))
            throw Error('FUNCTION_CHANGED')
        const current = new Map(
            route.items.map(({id, measurementConfig}) => [id, measurementConfig]),
        )
        if (changes.every(({itemId}) => !current.has(itemId)))
            return {status: 'complete' as const, route}
        if (
            !changes.every(
                ({itemId, expectedDiagnosisConfig}) =>
                    current.has(itemId) &&
                    fingerprint(current.get(itemId)) === fingerprint(expectedDiagnosisConfig),
            )
        )
            throw Error('FUNCTION_CHANGED')
    }

    const receipt = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: calculationStandardMethods.STD500.deleteGroup,
            data: {...target, changes},
        },
        (value) =>
            parseSchema(
                z.object({
                    uid: z.literal(target.uid),
                    measureRouteId: z.literal(target.measureRouteId),
                    diagnosticRouteId: z.literal(target.diagnosticRouteId),
                    status: z.literal('saved'),
                    routeDeleted: z.boolean(),
                    changes: z.array(
                        z.object({itemId: z.int().positive(), status: z.literal('deleted')}),
                    ),
                }),
                value,
            ),
        {isCurrent},
    )
    const deletedIds = new Set(receipt.changes.map(({itemId}) => itemId))
    if (
        receipt.changes.length !== changes.length ||
        deletedIds.size !== changes.length ||
        changes.some(({itemId}) => !deletedIds.has(itemId))
    )
        throw Error('Неожиданный ответ при удалении функций.')

    const route = await readRoute()
    if (!route && receipt.routeDeleted) return {status: 'complete' as const, route}
    if (!route || receipt.routeDeleted || !matchesStd500CalculationTarget(route, target))
        throw Error('Повторное чтение не подтвердило состояние расчётного маршрута.')
    if (route.items.some(({id}) => deletedIds.has(id)))
        throw Error('Повторное чтение не подтвердило удаление функций.')
    return {status: 'complete' as const, route}
}

/** Сохраняет правку или удаление и подтверждает результат независимым чтением. */
export async function saveCalculationChange(
    change: CalculationChange,
    coverage: CoverageDecision,
    isCurrent: () => boolean,
    family: 'STD500' | 'STD510' = 'STD500',
) {
    const {diagnosisConfig, ...target} = change
    const methods = calculationStandardMethods[family]
    const identity = z.object({
        uid: z.literal(target.uid),
        measureRouteId: z.literal(target.measureRouteId),
        diagnosticRouteId: z.literal(target.diagnosticRouteId),
        itemId: z.literal(target.itemId),
    })
    const receipt = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: diagnosisConfig ? methods.edit : methods.delete,
            data: {
                ...target,
                ...(diagnosisConfig && {diagnosisConfig}),
                ...(coverage === 'unbound' && {allowUncovered: true}),
                ...(coverage === 'addSignal' && {addCoveringSignal: true}),
            },
        },
        (value) =>
            parseSchema(
                z.discriminatedUnion('status', [
                    identity.extend({
                        status: z.literal('saved'),
                        routeDeleted: z.literal(false),
                        diagnosisConfig: measurementConfigSchema,
                        sourceMeasureItemId: z.int().positive().nullish(),
                    }),
                    identity.extend({status: z.literal('deleted'), routeDeleted: z.boolean()}),
                    identity.extend({
                        status: z.literal('uncovered'),
                        routeDeleted: z.literal(false),
                        canAddSignal: z.boolean(),
                        reason: z.string().optional(),
                        requiredFrequency: z.number(),
                        requiredDuration: z.number(),
                    }),
                ]),
                value,
            ),
        {isCurrent},
    )
    if (diagnosisConfig && receipt.status === 'uncovered') return receipt
    if ((diagnosisConfig ? 'saved' : 'deleted') !== receipt.status)
        throw Error('Неожиданный ответ при сохранении функции.')
    const rows = await readDiagnosticRoutes(target.uid, [target.diagnosticRouteId], isCurrent)
    const route = rows.find((row) => row.id === target.diagnosticRouteId)
    if (!route && receipt.status === 'deleted' && receipt.routeDeleted)
        return {status: 'complete' as const, route}
    if (
        !route ||
        receipt.routeDeleted ||
        calculationStandardFamily(route.raw) !== family ||
        route.raw.measureRouteId !== target.measureRouteId
    )
        throw Error('Повторное чтение не подтвердило состояние расчётного маршрута.')
    const row = route.items.find((item) => item.id === target.itemId)
    if (
        receipt.status === 'saved'
            ? !row || fingerprint(row.measurementConfig) !== fingerprint(receipt.diagnosisConfig)
            : !!row
    )
        throw Error('Повторное чтение не подтвердило изменение функции.')
    if (coverage === 'addSignal' && receipt.status === 'saved') {
        const sourceId = receipt.sourceMeasureItemId
        if (!sourceId || row?.raw.sourceMeasureItemId !== sourceId)
            throw Error('Повторное чтение не подтвердило связь функции с измерительным сигналом.')
        const measurements = await routesRepository.getRoutes(target.uid, isCurrent)
        const source = measurements.find((entry) => entry.id === target.measureRouteId)
        if (!source?.items.some((item) => item.id === sourceId && item.enabled))
            throw Error('Повторное чтение не подтвердило сохранение измерительного сигнала.')
    }
    return {status: 'complete' as const, route}
}
