import {z} from 'zod'

import type {diagnosisGroups} from './diagnosis-snapshot'

type Row = Record<string, unknown>
type Snapshot = ReturnType<typeof diagnosisGroups>
type Block = {id: string; name: string; order: number}

const summary = z.object({complete: z.boolean(), items: z.array(z.unknown())})
const id = z.string().trim().min(1)
const owner = z.object({blockId: id, parameterIds: z.array(z.int()).nullish()})
const item = z.union([
    owner.extend({
        fulcrumId: id,
        code: z.enum([
            'axialSpectrum',
            'verticalSpectrum',
            'horizontalSpectrum',
            'verticalOrHorizontalSpectrum',
            'envelopeSpectrum',
            'slidingBearing',
            'rollingBearing',
            'diagnosticParameter',
            'phaseSignal',
            'phaseOffset',
            'calculationUndefined',
            'excessUndefined',
            'unsupported',
            'unsupportedFormula',
            'manual',
            'unresolved',
        ]),
    }),
    owner.extend({
        fulcrumId: z.null().optional(),
        code: z.enum(['rule', 'wheel', 'sleeve', 'gear', 'belt']),
    }),
    owner.extend({
        fulcrumId: z.null().optional(),
        code: z.literal('requiredFulcrum'),
        requiredPointNo: z.int().positive(),
    }),
])

export type Reason = {
    code: z.infer<typeof item>['code']
    block?: Block
    pointNo?: number
    pointOrder?: number
    pointId?: string
    requiredPointNo?: number
}

function savedCode(row: Row): Reason['code'] | null {
    switch (row.status) {
        case 1:
        case 'MissingData':
            if (row.missingReasonCode === 'LEGACY_REQUIRED_AXIAL_SPECTRUM_MISSING')
                return 'axialSpectrum'
            if (row.missingReasonCode === 'LEGACY_EXCESS_UNDEFINED') return 'excessUndefined'
            return null
        case 2:
        case 'ManualInputRequired':
            return 'manual'
        case 3:
        case 'Unsupported':
            return 'unsupported'
        case 4:
        case 'UnresolvedRouteItem':
            return 'unresolved'
        default:
            return null
    }
}

/** Читает признаки только из выбранной записи. Старый код относится к конкретной строке расчёта. */
export function diagnosisReasons(value: unknown, states: Row[], snapshot: Snapshot) {
    const entries: Reason[] = []
    const byState = new Map<Row, Reason[]>()
    const parsed = summary.safeParse(value)
    let unknown = parsed.success ? !parsed.data.complete : value != null
    const byId = new Map<number, Reason[]>()
    for (const raw of parsed.data?.items ?? []) {
        const row = item.safeParse(raw).data
        const block = row && snapshot.owners?.get(row.blockId)
        const points = row?.fulcrumId
            ? snapshot.fulcrums?.filter((f) => f.id === row.fulcrumId)
            : undefined
        const point = points?.length === 1 ? points[0] : undefined
        if (!row || !block || (row.fulcrumId && point?.blockId !== block.id)) {
            unknown = true
            continue
        }
        if (
            (point && point.pointNo >= 1000) ||
            (row.code === 'requiredFulcrum' && row.requiredPointNo >= 1000)
        )
            continue
        const reason: Reason = {
            code: row.code,
            block,
            pointId: point?.id,
            pointNo: point?.pointNo,
            pointOrder: point?.order,
            requiredPointNo: row.code === 'requiredFulcrum' ? row.requiredPointNo : undefined,
        }
        // missVandH — отдельный результат отбора. CBlock::missFlagsDescr
        // не добавляет его к направлениям в общей сводке. Сохраняем для «?».
        if (row.code !== 'verticalOrHorizontalSpectrum') entries.push(reason)
        for (const key of row.parameterIds ?? []) {
            const list = byId.get(key) ?? []
            list.push(reason)
            byId.set(key, list)
        }
    }
    for (const state of states) {
        if (state.status === 'Calculated' || state.status === 0) continue
        const pointNo =
            typeof state.locatorFulcrumNo === 'number' &&
            Number.isSafeInteger(state.locatorFulcrumNo) &&
            state.locatorFulcrumNo > 0
                ? state.locatorFulcrumNo
                : undefined
        if (pointNo && pointNo >= 1000) continue
        const points = snapshot.fulcrums?.filter((f) => f.pointNo === pointNo)
        const point = points?.length === 1 ? points[0] : undefined
        if (point && typeof state.diagnosisParameterId === 'number') {
            const reasons = byId
                .get(state.diagnosisParameterId)
                ?.filter(
                    (reason) =>
                        reason.block?.id === point.blockId &&
                        (!reason.pointId || reason.pointId === point.id),
                )
            if (reasons?.length) {
                byState.set(state, reasons)
                continue
            }
        }
        // В неполной сводке дополняем только строки без собственной причины.
        if (parsed.success && !unknown) continue
        const code = savedCode(state)
        if (!code) {
            unknown = true
            continue
        }
        const reason = {
            code,
            pointNo,
            pointId: point?.id,
            pointOrder: point?.order,
            block: point && snapshot.owners?.get(point.blockId),
        }
        entries.push(reason)
        byState.set(state, [reason])
    }
    return {entries, byState, unknown, legacy: !parsed.success}
}
