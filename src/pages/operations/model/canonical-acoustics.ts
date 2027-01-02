import type {AcousticRecord, SpectraEntry} from '@/features/measurement-selection'

export type CanonicalAcousticSource = 'archive' | 'savedMeasurements' | 'measurementSamples'
export type OperationsAcousticSource = Exclude<CanonicalAcousticSource, 'measurementSamples'>

export interface CanonicalAcousticPeriod {
    source: CanonicalAcousticSource
    ts: string
    objectIdKnown: boolean
    objectId: string | null
    unitId?: string
    acsTypes?: number[]
    recordCount?: number
    measurementId?: string | null
}

export type OperationsAcousticPeriod = CanonicalAcousticPeriod & {
    source: OperationsAcousticSource
}

export type CanonicalAcousticRecord = Omit<AcousticRecord, 'source' | 'payloadSha256'> & {
    source: CanonicalAcousticSource
    payloadSha256?: string | null
    periodIndex?: number
}

export type OperationsSpectraEntry = Omit<
    SpectraEntry,
    'period' | 'source' | 'payloadSha256'
> & {
    source: OperationsAcousticSource
    period: OperationsAcousticPeriod
    payloadSha256?: string
    periodIndex?: number
}

export interface CanonicalAcousticLoadError {
    period: CanonicalAcousticPeriod
    message: string
}

function normalizedSha(value: string | null | undefined): string | null {
    if (!value) return null
    return value.toUpperCase()
}

export function canonicalPeriodKey(period: CanonicalAcousticPeriod): string {
    return JSON.stringify([
        period.source,
        period.ts,
        period.objectIdKnown,
        period.objectId,
        period.unitId ?? null,
    ])
}

export function canonicalRecordKey(
    uid: number,
    record: CanonicalAcousticRecord,
    period: CanonicalAcousticPeriod,
): string {
    return JSON.stringify([
        uid,
        record.source,
        period.source,
        period.ts,
        period.objectIdKnown,
        period.objectId,
        period.unitId ?? null,
        record.recordKind,
        record.recordId,
        normalizedSha(record.payloadSha256),
    ])
}

export function periodForRecord(
    record: {periodIndex?: number},
    periods: CanonicalAcousticPeriod[],
    fallback: CanonicalAcousticPeriod,
): CanonicalAcousticPeriod {
    if (record.periodIndex === undefined) return fallback
    const period = periods[record.periodIndex]
    if (!period) throw new Error(`Некорректный periodIndex: ${record.periodIndex}`)
    return period
}

export function toCanonicalSpectraEntry(
    record: CanonicalAcousticRecord,
    period: CanonicalAcousticPeriod,
    uid: number,
    aggregateName: string,
): OperationsSpectraEntry {
    const source = period.source
    if (source === 'measurementSamples') {
        throw new Error('measurementSamples не поддерживается для DSP')
    }
    if (record.source === 'measurementSamples') {
        throw new Error('measurementSamples не поддерживается для DSP')
    }
    if (record.source !== source) throw new Error('Source mismatch')
    const operationsSource: OperationsAcousticSource = source
    const operationsPeriod: OperationsAcousticPeriod = {...period, source: operationsSource}
    const {payloadSha256, periodIndex, ...recordFields} = record
    if (
        (record.recordKind === 'vector' || record.source === 'savedMeasurements') &&
        !payloadSha256
    ) {
        throw new Error('Отсутствует payloadSha256 для записи')
    }
    return {
        ...recordFields,
        source: operationsSource,
        ...(payloadSha256 ? {payloadSha256} : {}),
        key: canonicalRecordKey(uid, record, period),
        uid,
        aggregateName,
        period: operationsPeriod,
        ...(periodIndex === undefined ? {} : {periodIndex}),
    }
}

function sameIdentity(left: OperationsSpectraEntry, right: OperationsSpectraEntry): boolean {
    return (
        left.uid === right.uid &&
        left.source === right.source &&
        canonicalPeriodKey(left.period) === canonicalPeriodKey(right.period) &&
        left.recordKind === right.recordKind &&
        left.recordId === right.recordId &&
        normalizedSha(left.payloadSha256) === normalizedSha(right.payloadSha256)
    )
}

export function resolveCanonicalEntries(
    selected: OperationsSpectraEntry[],
    catalog: OperationsSpectraEntry[],
): OperationsSpectraEntry[] {
    const resolved: OperationsSpectraEntry[] = []
    const resolvedKeys = new Set<string>()
    for (const entry of selected) {
        const matches = catalog.filter((candidate) => sameIdentity(entry, candidate))
        const match = matches.length === 1 ? matches[0] : undefined
        if (match && !resolvedKeys.has(match.key)) {
            resolvedKeys.add(match.key)
            resolved.push(match)
        }
    }
    return resolved
}
