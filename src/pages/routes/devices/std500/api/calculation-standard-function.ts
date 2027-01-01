import {z} from 'zod'

import {functionConfigFieldsSchema} from '@/entities/route'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import {readDiagnosticRoutes, routesRepository} from '../../../api/routes-repository'
import type {EditorConfigFields} from '../../../model/editor-config'
import type {MeasureRoute} from '../../../model/types'
import {fingerprint} from '../../../utils/utils'
import {
    calculationStandardFamily,
    hasDeviceCalculationProfile,
    type CalculationStandardFamily,
} from '../model/calculation-standard-family'
import type {CoverageDecision} from './std500-calculation-change'

export type CalculationManualTarget = {
    uid: number
    measureRouteId: number
    diagnosticRouteId: number
    expectedRevision: string
    calculationFamily: CalculationStandardFamily
}

export type CalculationManualRequest = CalculationManualTarget & {
    diagnosisConfig: {standard: EditorConfigFields}
}

const itemId = z.int().positive()
const config = z.object({
    standard: functionConfigFieldsSchema.extend({
        fulcrumNo: z.int().min(1).max(1000),
        direction: z.enum(['Vert', 'Horz', 'Axial']),
    }),
})
const uncovered = z.object({
    status: z.literal('uncovered'),
    requiredFrequency: z.number().nonnegative(),
    requiredDuration: z.number().nonnegative(),
    canAddSignal: z.boolean(),
    coveringSignalUpperFreq: z.number().positive().optional(),
    coveringSignalSize: z.number().positive().optional(),
    reason: z.string().optional(),
})
const normalized = z.object({
    diagnosisConfig: config,
    duplicateItemId: itemId.nullable(),
    sourceMeasureItemId: itemId.nullable(),
})
const preview = z.discriminatedUnion('status', [
    normalized.extend({status: z.literal('ready')}),
    uncovered.extend(normalized.shape),
])
const saved = z.object({
    status: z.literal('saved'),
    itemId,
    diagnosisConfig: config,
    sourceMeasureItemId: itemId.nullable(),
})

export type CalculationManualPreview = z.infer<typeof preview>
export type CalculationManualCoverage = z.infer<typeof uncovered>

function validateCoverage(coverage: CalculationManualCoverage, family: CalculationStandardFamily) {
    if (
        hasDeviceCalculationProfile(family) &&
        coverage.canAddSignal &&
        (!coverage.coveringSignalUpperFreq || !coverage.coveringSignalSize)
    )
        throw Error('Неожиданный ответ при подборе измерительного сигнала.')
}

/** Нормализует параметры и проверяет дубликат и покрытие без записи. */
export function previewCalculationStandardFunction(
    request: CalculationManualRequest,
    isCurrent: () => boolean,
) {
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.previewCalculationStandardFunction,
            data: request,
        },
        (value) => {
            const result = parseSchema(preview, value)
            const {fulcrumNo, direction} = request.diagnosisConfig.standard
            const body = result.diagnosisConfig.standard
            if (body.fulcrumNo !== fulcrumNo || body.direction !== direction)
                throw Error('Неожиданный ответ при проверке расчётной функции.')
            if (result.status === 'uncovered') validateCoverage(result, request.calculationFamily)
            return result
        },
        {isCurrent},
    )
}

/** Сохраняет подтверждённый черновик и проверяет ID, параметры и источник повторным чтением. */
export async function saveCalculationStandardFunction(
    request: CalculationManualRequest,
    replaceItemId: number | null,
    coverage: CoverageDecision,
    base: MeasureRoute,
    isCurrent: () => boolean,
) {
    const receipt = await diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.saveCalculationStandardFunction,
            data: {
                ...request,
                ...(replaceItemId !== null && {replaceItemId}),
                ...(coverage === 'unbound' && {allowUncovered: true}),
                ...(coverage === 'addSignal' && {addCoveringSignal: true}),
            },
        },
        (value) => parseSchema(z.discriminatedUnion('status', [saved, uncovered]), value),
        {isCurrent},
    )
    if (receipt.status === 'uncovered') {
        validateCoverage(receipt, request.calculationFamily)
        return receipt
    }
    const {uid, diagnosticRouteId, measureRouteId, calculationFamily} = request
    const sourceId = receipt.sourceMeasureItemId
    const [diagnostics, measurements] = await Promise.all([
        readDiagnosticRoutes(uid, [diagnosticRouteId], isCurrent),
        coverage === 'addSignal' ? routesRepository.getRoutes(uid, isCurrent) : undefined,
    ])
    const route = diagnostics.find(({id}) => id === diagnosticRouteId)
    if (
        !route ||
        route.raw.measureRouteId !== measureRouteId ||
        calculationStandardFamily(route.raw) !== calculationFamily
    )
        throw Error('Повторное чтение не подтвердило состояние расчётного маршрута.')
    const item = route.items.find(({id}) => id === receipt.itemId)
    if (
        !item ||
        (replaceItemId === null
            ? base.items.some(({id}) => id === item.id)
            : item.id !== replaceItemId) ||
        fingerprint(item.measurementConfig) !== fingerprint(receipt.diagnosisConfig) ||
        (item.raw.sourceMeasureItemId ?? null) !== sourceId
    )
        throw Error('Повторное чтение не подтвердило сохранение расчётной функции.')
    if (
        coverage === 'addSignal' &&
        !measurements?.some(
            ({id, items}) =>
                id === measureRouteId && items.some(({id, enabled}) => id === sourceId && enabled),
        )
    )
        throw Error('Повторное чтение не подтвердило сохранение измерительного сигнала.')
    return {status: 'complete' as const, route, measurements}
}
