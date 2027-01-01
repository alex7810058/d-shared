import {z} from 'zod'

import {routeIdSchema} from '../../../api/schemas'
import {manualRouteDevices} from '../../../model/creation'
import type {ConfigKind, MeasureRoute, RouteItem} from '../../../model/types'
import {fingerprint, unwrap} from '../../../utils/utils'

const signalSchema = z.object({
    mode: z.string().min(1),
    size: z.int().positive(),
    input: z.string().min(1),
    units: z.string().min(1),
    direction: z.enum(['Horz', 'Vert', 'Axial']),
    fulcrumNo: routeIdSchema,
    inputKind: z.literal('Signal'),
    upperFreq: z.int().positive(),
    deviceType: z.string().min(1),
    filterFreq: z.number().nonnegative(),
    avgCount: z
        .union([z.literal(1), z.literal(2), z.literal(4), z.literal(8), z.literal(16)])
        .optional(),
    comment: z.string().optional(),
    frequencyBand: z.string().min(1).optional(),
    warnLimit: z.number().optional(),
    alarmLimit: z.number().optional(),
    harmonicNo: z.int().min(1).max(5).optional(),
})
const sourceSchema = signalSchema.omit({
    comment: true,
    frequencyBand: true,
    warnLimit: true,
    alarmLimit: true,
    harmonicNo: true,
})
const savedSignalSchema = signalSchema.strict()

export const calculationAverages = [1, 2, 4, 8, 16] as const
export type CalculationSignal = z.infer<typeof signalSchema>
export type CalculationConfig = Partial<Record<ConfigKind, CalculationSignal>>
export interface CalculationItem {
    id: number
    diagnosisConfig: CalculationConfig
}
export interface CalculationDraft {
    id: number
    uid: number
    measureRouteId: number
    name: string
    items: CalculationItem[]
}
export interface CalculationSourceRoute {
    id: number
    name: string
    items: Array<{id: number; kind: ConfigKind; body: CalculationSignal}>
}

/** Возвращает маршрутное имя сигнала по правилам CAcsMode::routeName. */
export function calculationSignalName({mode, upperFreq, filterFreq}: CalculationSignal) {
    if (!Number.isFinite(upperFreq)) return 'Си'
    if (mode === 'Ordinary') return `Си${upperFreq}п`
    if (mode === 'Rounded' && Number.isFinite(filterFreq))
        return `Си${upperFreq}о${filterFreq.toFixed(1)}`
    if (mode === 'Full') return `Си${upperFreq}пл`
    return 'Си'
}

/** Извлекает одну каноническую конфигурацию сигнала СТД-510 из измерительной функции. */
export function calculationSource(item: RouteItem, family: 'STD500' | 'STD510' = 'STD510') {
    const config = unwrap(item.measurementConfig)
    if (!item.enabled || !config || item.raw.requiresConfigKindSelection === true) return null
    const result = sourceSchema.safeParse(config.body)
    if (!result.success || result.data.deviceType !== family) return null
    const {
        mode,
        size,
        input,
        units,
        direction,
        fulcrumNo,
        inputKind,
        upperFreq,
        deviceType,
        filterFreq,
        avgCount,
    } = result.data
    return {
        kind: config.kind,
        body: {
            mode,
            size,
            input,
            units,
            direction,
            fulcrumNo,
            inputKind,
            upperFreq,
            deviceType,
            filterFreq,
            ...(avgCount && {avgCount}),
        },
    }
}

/** Определяет семейство сигнального расчёта V5 по первой сохранённой функции. */
export function calculationDraftFamily(draft: CalculationDraft) {
    return Object.values(draft.items[0]?.diagnosisConfig ?? {}).some(
        (body) => body?.deviceType === 'STD500',
    )
        ? 'STD500'
        : 'STD510'
}

/** Читает доступные сигналы связанного измерительного маршрута расчёта V5. */
export function findCalculationSourceRoute(
    draft: CalculationDraft,
    measure: MeasureRoute[],
    family: 'STD500' | 'STD510',
    diagnostic: MeasureRoute[] = [],
): CalculationSourceRoute | undefined {
    const used = new Set(
        diagnostic
            .filter(({id}) => id !== draft.id)
            .flatMap((route) => route.items.map(({id}) => id)),
    )
    const deviceCode = family === 'STD500' ? 21 : manualRouteDevices.STD510.code
    for (const route of measure) {
        if (route.id !== draft.measureRouteId) continue
        if (route.raw.targetDeviceTypeCode != null && route.raw.targetDeviceTypeCode !== deviceCode)
            continue
        const items = route.items.flatMap((item) => {
            if (used.has(item.id)) return []
            const config = calculationSource(item, family)
            return config ? [{id: item.id, ...config}] : []
        })
        if (items.length) return {id: route.id, name: route.name, items}
    }
}

/** Читает сохранённый расчётный сигнал одной функции через контракт V5. */
export function readCalculationSignal(item: RouteItem) {
    const config = unwrap(item.measurementConfig)
    if (!config || item.raw.requiresConfigKindSelection === true) return null
    const body = savedSignalSchema.safeParse(config.body)
    return body.success ? {kind: config.kind, body: body.data} : null
}

/** Восстанавливает черновик V5. Пустой состав принимается при проверке сохранения. */
export function readStd510CalculationDraft(
    route: MeasureRoute,
    allowEmpty = false,
): CalculationDraft | null {
    const measureRouteId = routeIdSchema.safeParse(route.raw.measureRouteId)
    if (
        !measureRouteId.success ||
        route.raw.measureRouteUnavailable === true ||
        (!allowEmpty && !route.items.length)
    )
        return null
    const items: CalculationItem[] = []
    for (const item of route.items) {
        const config = readCalculationSignal(item)
        if (!config) return null
        items.push({id: item.id, diagnosisConfig: {[config.kind]: config.body}})
    }
    return {
        id: route.id,
        uid: route.uid,
        measureRouteId: measureRouteId.data,
        name: route.raw.name ?? '',
        items,
    }
}

/** Сверяет состав маршрута и все расчётные значения независимо от порядка функций. */
export function matchesCalculation(actual: MeasureRoute, expected: CalculationDraft) {
    const draft = readStd510CalculationDraft(actual, expected.items.length === 0)
    if (
        !draft ||
        draft.name !== expected.name ||
        draft.uid !== expected.uid ||
        draft.measureRouteId !== expected.measureRouteId ||
        draft.items.length !== expected.items.length
    )
        return false
    const byId = new Map(draft.items.map((item) => [item.id, item.diagnosisConfig]))
    return expected.items.every(({id, diagnosisConfig}) => {
        const actualConfig = byId.get(id)
        return (
            actualConfig &&
            Object.entries(diagnosisConfig).every(([kind, body]) => {
                const actualBody = actualConfig[kind as ConfigKind]
                return (
                    actualBody &&
                    jsonFingerprint(actualBody) === jsonFingerprint(signalSchema.parse(body))
                )
            })
        )
    })
}

function jsonFingerprint(body: CalculationSignal) {
    return fingerprint(
        Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined)),
    )
}

function coversCalculation(source: CalculationSignal, target: CalculationSignal) {
    return (
        source.upperFreq >= target.upperFreq &&
        source.size * target.upperFreq >= target.size * source.upperFreq
    )
}

/** Подбирает первый свободный измерительный сигнал, покрывающий параметры расчёта. */
export function prepareCalculationItem(
    signal: CalculationSignal,
    candidates: CalculationSourceRoute['items'],
): {item: CalculationItem} | {error: string} {
    const parsed = savedSignalSchema.safeParse(signal)
    if (!parsed.success || parsed.data.comment?.includes('\0'))
        return {error: 'Проверьте параметры расчётной функции.'}

    const target = parsed.data
    const source = candidates.find(
        ({body}) =>
            body.fulcrumNo === target.fulcrumNo &&
            body.direction === target.direction &&
            coversCalculation(body, target),
    )
    if (!source)
        return {error: 'Нет подходящего сигнала в измерительном маршруте для этих параметров.'}
    return {
        item: {
            id: source.id,
            diagnosisConfig: {[source.kind]: {...target, input: source.body.input}},
        },
    }
}

/** Проверяет состав черновика по свежим измерительным данным перед записью. */
export function validateCalculationSources(draft: CalculationDraft, measure: MeasureRoute[]) {
    const family = calculationDraftFamily(draft)
    const route = findCalculationSourceRoute(draft, measure, family)
    for (const item of draft.items) {
        const input = route?.items.find(({id}) => id === item.id)
        if (!input)
            throw new Error(`Измерительная функция №${item.id} недоступна в маршруте ${family}.`)
        const result = signalSchema.strict().safeParse(item.diagnosisConfig[input.kind])
        if (!result.success || result.data.comment?.includes('\0')) {
            throw new Error(`Проверьте параметры расчётной функции №${item.id}.`)
        }
        const signal = result.data
        if (
            signal.fulcrumNo !== input.body.fulcrumNo ||
            signal.direction !== input.body.direction
        ) {
            throw new Error(`Опора или направление измерительной функции №${item.id} изменились.`)
        }
        if (!coversCalculation(input.body, signal)) {
            throw new Error(
                `Сигнал №${item.id} должен покрывать верхнюю частоту и длительность расчётной функции.`,
            )
        }
    }
}
