import type {
    CanonicalAcousticPeriod,
    CanonicalAcousticRecord,
    OperationsSpectraEntry,
} from './canonical-acoustics'
import {periodForRecord} from './canonical-acoustics'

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

export type DspSelectorRecord = Pick<
    CanonicalAcousticRecord,
    'source' | 'recordKind' | 'recordId' | 'payloadSha256' | 'periodIndex'
>

/** Преобразует запись акустики в селектор для getAcousticSeries. */
export function toSeriesSelector(entry: OperationsSpectraEntry): SeriesRecord {
    const record: SeriesRecord = {
        source: entry.source,
        recordKind: entry.recordKind,
        recordId: entry.recordId,
    }
    if (entry.recordKind === 'vector' || entry.source === 'savedMeasurements') {
        if (!entry.payloadSha256) throw new Error('Отсутствует payloadSha256 для записи')
        record.expectedPayloadSha256 = entry.payloadSha256
    }
    return record
}

export function dspSelector(record: DspSelectorRecord, period: CanonicalAcousticPeriod): DspRecord {
    if (record.source !== period.source) throw new Error('Source mismatch')
    if (record.source === 'measurementSamples' || period.source === 'measurementSamples') {
        throw new Error('measurementSamples не поддерживается для DSP')
    }
    const selector = {
        source: record.source,
        recordKind: record.recordKind,
        recordId: record.recordId,
        ts: period.ts,
        objectIdKnown: period.objectIdKnown,
        objectId: period.objectId,
    }
    if (record.source === 'archive' && record.recordKind === 'scalar') {
        return {...selector, payloadSha256: null}
    }
    const payloadSha256 = record.payloadSha256
    if (!payloadSha256) throw new Error('Отсутствует payloadSha256 для DSP')
    return {...selector, payloadSha256}
}

/**
 * Для одиночной записи использует её exact period. Для mass selection periods
 * позволяют применить record.periodIndex к исходному массиву periods.
 */
export function toDspSelector(
    entry: OperationsSpectraEntry,
    periods?: CanonicalAcousticPeriod[],
): DspRecord {
    const record: DspSelectorRecord = {
        source: entry.source,
        recordKind: entry.recordKind,
        recordId: entry.recordId,
        payloadSha256: entry.payloadSha256,
        ...(entry.periodIndex === undefined ? {} : {periodIndex: entry.periodIndex}),
    }
    const period = periods ? periodForRecord(record, periods, entry.period) : entry.period
    return dspSelector(record, period)
}
