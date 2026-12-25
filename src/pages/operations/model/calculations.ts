import type {SpectraEntry} from '@/features/measurement-selection'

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
export function toSeriesSelector(entry: SpectraEntry): SeriesRecord {
    const record: SeriesRecord = {
        source: entry.source,
        recordKind: entry.recordKind,
        recordId: entry.recordId,
    }
    // expectedPayloadSha256 передаём только если SHA известен и.source !== 'measurementSamples'
    if (entry.source !== 'measurementSamples' && entry.payloadSha256) {
        record.expectedPayloadSha256 = entry.payloadSha256
    }
    return record
}

/**
 * Преобразует запись акустики в селектор для runDspAssembly / getDspVisualization.
 * Использует payloadSha256, ts и objectId из периода записи.
 * ts — строка UTC как есть (6 знаков), не через Date.toISOString().
 */
export function toDspSelector(entry: SpectraEntry): DspRecord {
    return {
        source: entry.source,
        recordKind: entry.recordKind,
        recordId: entry.recordId,
        ts: entry.period.ts,
        objectIdKnown: entry.period.objectIdKnown,
        objectId: entry.period.objectId,
        // archive scalar → payloadSha256: null; остальные — SHA из записи
        payloadSha256:
            entry.source === 'archive' && entry.recordKind === 'scalar'
                ? null
                : entry.payloadSha256,
    }
}
