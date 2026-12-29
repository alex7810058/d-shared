import type {GetAcousticSeriesResponse} from '../api/acoustic-series-repository'
import type {RunDspAssemblyResponse} from '../api/dsp-execution-repository'
import type {GetDspVisualizationResponse} from '../api/dsp-visualization-repository'
import {decodeFloatPayload} from '../utils/float-payload'
import type {OperationsSpectrumSeries, OperationsSeriesAxisUnit} from './acoustic-series'
import type {DisplayType} from './calculations'
import {
    VISUALIZATION_LABELS,
    initialStateInfo,
    type RequestKind,
    type RequestState,
    type StateInfo,
} from './calculations-graph'

export function toSpectrumSeries(
    axis: {origin: number | null; step: number | null; unit: string | null},
    amplitudes: Float32Array | Float64Array,
): OperationsSpectrumSeries {
    return {
        axisUnit: (axis.unit ?? 'sample') as OperationsSeriesAxisUnit,
        origin: axis.origin ?? 0,
        step: axis.step ?? 1,
        amplitudes,
    }
}

/**
 * Преобразует ответ запроса графика в модель для отрисовки.
 * Чистая функция без React — покрывается юнит-тестами на мок-ответах API.
 */
export function mapGraphResponse(
    req: RequestState,
    displayType: DisplayType,
): {graphData: OperationsSpectrumSeries | null; yLabel: string} {
    const fallback = {graphData: null, yLabel: 'Амплитуда'}
    if (!req.data || !req.kind) return fallback

    if (req.kind === 'series') {
        const item = (req.data as GetAcousticSeriesResponse).series[0]
        if (!item || item.sampleCount <= 0) return fallback
        try {
            const amplitudes = decodeFloatPayload(
                item.payloadBase64,
                item.encoding,
                item.sampleCount,
                item.payloadSha256,
            )
            return {graphData: toSpectrumSeries(item.axis, amplitudes), yLabel: 'Амплитуда'}
        } catch {
            return fallback
        }
    }

    if (req.kind === 'dsp') {
        const response = req.data as RunDspAssemblyResponse
        const result = response.results[0]
        const inline = response.inlineResults[0]
        if (response.status !== 'PREVIEW_READY' || !result || !inline) return fallback
        try {
            const amplitudes = decodeFloatPayload(
                inline.values.payloadBase64,
                inline.values.encoding,
                inline.values.sampleCount,
                inline.values.payloadSha256,
            )
            return {
                graphData: toSpectrumSeries(result.axis, amplitudes),
                yLabel: result.acsType === 1 ? 'Амплитуда, спектр' : 'Амплитуда',
            }
        } catch {
            return fallback
        }
    }

    const item = (req.data as GetDspVisualizationResponse).series[0]
    if (!item || item.sampleCount <= 0) return fallback
    try {
        const amplitudes = decodeFloatPayload(
            item.payloadBase64,
            item.encoding,
            item.sampleCount,
            item.payloadSha256,
        )
        return {
            graphData: toSpectrumSeries(item.axis, amplitudes),
            yLabel: VISUALIZATION_LABELS[displayType] ?? 'Амплитуда',
        }
    } catch {
        return fallback
    }
}

/** Извлекает ключевые поля состояния из ответа запроса. Чистая функция. */
export function mapStateInfo(kind: RequestKind, data: unknown): StateInfo {
    if (kind === 'dsp') {
        const r = data as RunDspAssemblyResponse
        return {
            status: r.status,
            runId: r.runId,
            cacheRetained: r.cacheRetained,
            saveSupported: r.saveSupported,
            failuresCount: r.failures.length,
        }
    }
    if (kind === 'series') {
        return {...initialStateInfo, status: (data as GetAcousticSeriesResponse).status}
    }
    if (kind === 'visualization') {
        return {...initialStateInfo, status: (data as GetDspVisualizationResponse).status}
    }
    return initialStateInfo
}
