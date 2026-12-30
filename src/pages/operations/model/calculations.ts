import type {
    CanonicalAcousticPeriod,
    CanonicalAcousticRecord,
    OperationsSpectraEntry,
} from './canonical-acoustics'

/** Тип отображения графика на вкладке «Расчёты». */
export type DisplayType =
    | 'none'
    | 'signal'
    | 'spectrum'
    | 'phase'
    | 'phaseDiff'
    | 'autocorrelation'
    | 'distribution'

/** Селектор записи для getAcousticSeries (view: "full"). */
export interface SeriesRecord {
    source: string
    recordKind: string
    recordId: number
    expectedPayloadSha256?: string
}

/** Селектор записи для runDspAssembly / getDspVisualization. */
export interface DspRecord {
    source: string
    recordKind: string
    recordId: number
    ts: string
    objectIdKnown: boolean
    objectId: string | null
    payloadSha256: string | null
}

/**
 * Преобразует запись акустики в селектор для getAcousticSeries.
 * Использует expectedPayloadSha256 (именно это поле ожидает API).
 */
export function toSeriesSelector(entry: OperationsSpectraEntry): SeriesRecord {
    const record: SeriesRecord = {
        source: entry.source,
        recordKind: entry.recordKind,
        recordId: entry.recordId,
    }
    if (entry.recordKind === 'vector' && entry.payloadSha256) {
        record.expectedPayloadSha256 = entry.payloadSha256
    }
    return record
}

export function dspSelector(
    record: CanonicalAcousticRecord,
    period: CanonicalAcousticPeriod,
): DspRecord {
    if (record.source !== period.source) throw new Error('Source mismatch')
    if (record.source === 'measurementSamples' || period.source === 'measurementSamples') {
        throw new Error('measurementSamples не поддерживается для DSP')
    }
    return {
        source: record.source,
        recordKind: record.recordKind,
        recordId: record.recordId,
        ts: period.ts,
        objectIdKnown: period.objectIdKnown,
        objectId: period.objectId,
        payloadSha256:
            record.source === 'archive' && record.recordKind === 'scalar'
                ? null
                : (record.payloadSha256 ?? null),
    }
}

/**
 * Преобразует запись акустики в селектор для runDspAssembly / getDspVisualization.
 * Использует payloadSha256, ts и objectId из периода записи.
 * ts — строка UTC как есть (6 знаков), не через Date.toISOString().
 */
export function toDspSelector(entry: OperationsSpectraEntry): DspRecord {
    return dspSelector(
        {
            source: entry.source,
            recordKind: entry.recordKind,
            recordId: entry.recordId,
            payloadSha256: entry.payloadSha256,
        },
        entry.period,
    )
}
