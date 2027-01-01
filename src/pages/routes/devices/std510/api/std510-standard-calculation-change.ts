import {z} from 'zod'

import {measurementConfigSchema} from '@/entities/route'
import {apiIfaces, diezApi} from '@/shared/api'
import {calculationStandardMethods} from '@/shared/api/api-methods'
import {parseSchema} from '@/shared/lib/validation'

import {readDiagnosticRoutes, routesRepository} from '../../../api/routes-repository'
import {fingerprint} from '../../../utils/utils'
import type {CalculationChange, CoverageDecision} from '../../std500/api/std500-calculation-change'
import {calculationWireFields} from '../../std500/model/calculation-function'
import {
    calculationStandardFamily,
    hasDeviceCalculationProfile,
    type CalculationStandardFamily,
} from '../../std500/model/calculation-standard-family'

const coverageSchema = z.object({
    itemId: z.int().positive(),
    status: z.literal('uncovered'),
    routeDeleted: z.literal(false),
    canAddSignal: z.boolean(),
    reason: z.string().optional(),
    requiredFrequency: z.number(),
    requiredDuration: z.number(),
    coveringSignalUpperFreq: z.int().positive().optional(),
    coveringSignalSize: z.int().positive().optional(),
})

export type StandardCalculationCoverage = z.infer<typeof coverageSchema>
export type StandardCalculationChange = Omit<
    CalculationChange,
    'uid' | 'measureRouteId' | 'diagnosticRouteId'
>
export type StandardCalculationTarget = Pick<
    CalculationChange,
    'uid' | 'measureRouteId' | 'diagnosticRouteId'
>
export type StandardCalculationBatch = Array<{
    change: StandardCalculationChange
    decision: CoverageDecision
}>

const savedItem = z.discriminatedUnion('status', [
    z.object({
        itemId: z.int().positive(),
        status: z.literal('saved'),
        diagnosisConfig: measurementConfigSchema,
        sourceMeasureItemId: z.int().positive().nullable(),
    }),
    z.object({itemId: z.int().positive(), status: z.literal('deleted')}),
])

export type StandardCalculationSaveReceipt = {
    status: 'saved'
    routeDeleted: boolean
    changes: Array<z.infer<typeof savedItem>>
}

function validateCoveringSignal(
    coverage: StandardCalculationCoverage,
    family: CalculationStandardFamily,
) {
    if (
        hasDeviceCalculationProfile(family) &&
        coverage.canAddSignal &&
        (!coverage.coveringSignalUpperFreq || !coverage.coveringSignalSize)
    )
        throw Error('Неожиданный ответ при подборе измерительного сигнала.')
    return coverage
}

function targetSchema(target: StandardCalculationTarget) {
    return z.object({
        uid: z.literal(target.uid),
        measureRouteId: z.literal(target.measureRouteId),
        diagnosticRouteId: z.literal(target.diagnosticRouteId),
    })
}

/** Приводит нижнюю границу фазы к целому числу при передаче в расчётный маршрут. */
export function std510WireChange(change: StandardCalculationChange): StandardCalculationChange {
    const body = change.diagnosisConfig?.standard
    if (!body) return change
    const standard = calculationWireFields(body)
    return standard === body ? change : {...change, diagnosisConfig: {standard}}
}

/** Проверяет покрытие правки при смене функции, сохраняя исходные данные в базе. */
export async function previewStandardCalculationCoverage(
    family: CalculationStandardFamily,
    target: StandardCalculationTarget,
    change: StandardCalculationChange,
    isCurrent: () => boolean,
) {
    const identity = targetSchema(target).extend({itemId: z.literal(change.itemId)})
    const methods = calculationStandardMethods[family]
    const inlinePreview = 'edit' in methods
    const receipt = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: inlinePreview ? methods.edit : methods.preview,
            data: {
                ...target,
                ...std510WireChange(change),
                ...(inlinePreview && {previewCoverage: true}),
            },
        },
        (value) =>
            parseSchema(
                z.discriminatedUnion('status', [
                    identity.extend({status: z.literal('ready')}),
                    identity
                        .extend(coverageSchema.shape)
                        .extend({itemId: z.literal(change.itemId)}),
                ]),
                value,
            ),
        {isCurrent},
    )
    return receipt.status === 'uncovered' ? validateCoveringSignal(receipt, family) : receipt
}

/** Сохраняет правки функций маршрута одной операцией и проверяет квитанцию записи. */
export async function saveStandardCalculationChanges(
    family: CalculationStandardFamily,
    target: StandardCalculationTarget,
    changes: StandardCalculationBatch,
    isCurrent: () => boolean,
): Promise<StandardCalculationSaveReceipt | StandardCalculationCoverage> {
    const identity = targetSchema(target)
    const input = changes.map(({change, decision}) => {
        const {diagnosisConfig, ...expected} = std510WireChange(change)
        return {
            ...expected,
            ...(!hasDeviceCalculationProfile(family) || diagnosisConfig ? {diagnosisConfig} : {}),
            ...(decision === 'addSignal' && {addCoveringSignal: true}),
            ...(decision === 'unbound' && {allowUncovered: true}),
        }
    })
    const receipt = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: calculationStandardMethods[family].save,
            data: {...target, changes: input},
        },
        (value) =>
            parseSchema(
                z.discriminatedUnion('status', [
                    identity.extend({
                        status: z.literal('saved'),
                        routeDeleted: z.boolean(),
                        changes: z.array(savedItem),
                    }),
                    identity.extend(coverageSchema.shape),
                ]),
                value,
            ),
        {isCurrent},
    )
    if (receipt.status === 'uncovered') {
        if (input.some(({itemId}) => itemId === receipt.itemId))
            return validateCoveringSignal(receipt, family)
        throw Error('Неожиданный ответ при сохранении функции.')
    }
    const results = new Map(receipt.changes.map((item) => [item.itemId, item]))
    if (
        results.size !== input.length ||
        receipt.changes.length !== input.length ||
        input.some(
            ({itemId, diagnosisConfig}) =>
                results.get(itemId)?.status !== (diagnosisConfig ? 'saved' : 'deleted'),
        )
    )
        throw Error('Неожиданный ответ при сохранении функций.')
    return receipt
}

/** Сверяет квитанцию записи с перечитанными функциями и добавленными сигналами. */
export async function readSavedStandardCalculationChanges(
    family: CalculationStandardFamily,
    target: StandardCalculationTarget,
    receipt: StandardCalculationSaveReceipt,
    changes: StandardCalculationBatch,
    isCurrent: () => boolean,
) {
    const routes = await readDiagnosticRoutes(target.uid, [target.diagnosticRouteId], isCurrent)
    const route = routes.find(({id}) => id === target.diagnosticRouteId)
    if (receipt.routeDeleted) {
        if (route || receipt.changes.some(({status}) => status === 'saved'))
            throw Error('Повторное чтение не подтвердило удаление расчётного маршрута.')
        return route
    }
    if (
        !route ||
        calculationStandardFamily(route.raw) !== family ||
        route.raw.measureRouteId !== target.measureRouteId
    )
        throw Error('Повторное чтение не подтвердило состояние расчётного маршрута.')

    const addSignalIds = new Set(
        changes.filter(({decision}) => decision === 'addSignal').map(({change}) => change.itemId),
    )
    const addedSources: number[] = []
    for (const result of receipt.changes) {
        const item = route.items.find(({id}) => id === result.itemId)
        if (result.status === 'deleted') {
            if (item) throw Error('Повторное чтение не подтвердило удаление функции.')
        } else {
            if (
                !item ||
                fingerprint(item.measurementConfig) !== fingerprint(result.diagnosisConfig) ||
                (item.raw.sourceMeasureItemId ?? null) !== result.sourceMeasureItemId
            )
                throw Error('Повторное чтение не подтвердило сохранение функции.')
            if (addSignalIds.has(result.itemId)) {
                if (!result.sourceMeasureItemId)
                    throw Error('Повторное чтение не подтвердило связь с сигналом.')
                addedSources.push(result.sourceMeasureItemId)
            }
        }
    }
    if (addedSources.length) {
        const measurements = await routesRepository.getRoutes(target.uid, isCurrent)
        const source = measurements.find(({id}) => id === target.measureRouteId)
        if (
            !addedSources.every((id) =>
                source?.items.some((item) => item.id === id && item.enabled),
            )
        )
            throw Error('Повторное чтение не подтвердило сохранение измерительного сигнала.')
    }
    return route
}
