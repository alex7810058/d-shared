import type {SpectraEntry} from '@/features/measurement-selection/model/spectra'

export type CanonicalAcousticSource = 'archive' | 'savedMeasurements' | 'measurementSamples'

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

export interface CanonicalAcousticRecord {
    source: CanonicalAcousticSource
    recordKind: 'vector' | 'scalar'
    recordId: number
    payloadSha256?: string | null
    periodIndex?: number
    pointNo?: number
    acsType?: number
    acsMode?: number
}

export type OperationsSpectraEntry = Omit<SpectraEntry, 'period'> & {
    period: CanonicalAcousticPeriod
}

export function canonicalPeriodKey(period: CanonicalAcousticPeriod): string {
    return JSON.stringify([
        period.source,
        period.ts,
        period.objectIdKnown,
        period.objectId,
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
        record.recordKind,
        record.recordId,
    ])
}

export function periodForRecord(
    record: CanonicalAcousticRecord,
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
    if (record.source !== period.source) throw new Error('Source mismatch')
    if (record.source === 'measurementSamples' || period.source === 'measurementSamples') {
        throw new Error('measurementSamples не поддерживается для DSP')
    }
    return {
        ...record,
        source: record.source,
        payloadSha256: record.payloadSha256 ?? undefined,
        key: canonicalRecordKey(uid, record, period),
        uid,
        aggregateName,
        period,
    } as unknown as OperationsSpectraEntry
}

function sameIdentity(left: OperationsSpectraEntry, right: OperationsSpectraEntry): boolean {
    return (
        left.uid === right.uid &&
        left.source === right.source &&
        left.period.source === right.period.source &&
        left.recordKind === right.recordKind &&
        left.recordId === right.recordId &&
        left.period.ts === right.period.ts &&
        left.period.objectIdKnown === right.period.objectIdKnown &&
        left.period.objectId === right.period.objectId
    )
}

/** Разрешает выбранные строки только по точному источнику, ID записи и периоду. */
export function resolveCanonicalEntries(
    selected: OperationsSpectraEntry[],
    catalog: OperationsSpectraEntry[],
): OperationsSpectraEntry[] {
    const resolved: OperationsSpectraEntry[] = []
    for (const entry of selected) {
        const matches = catalog.filter((candidate) => sameIdentity(entry, candidate))
        if (matches.length === 1) {
            const match = matches[0]
            if (match) resolved.push(match)
        }
    }
    return resolved
}
