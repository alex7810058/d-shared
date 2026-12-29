import type {GetAcousticSeriesResponse} from '../api/acoustic-series-repository'
import type {RunDspAssemblyResponse} from '../api/dsp-execution-repository'
import type {GetDspVisualizationResponse} from '../api/dsp-visualization-repository'
import {decodeFloatPayload} from '../utils/float-payload'
import type {OperationsSpectrumSeries, OperationsSeriesAxisUnit} from './acoustic-series'
import {
    DISPLAY_Y_LABELS,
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

function decodeSeriesItem(item: {
    sampleCount: number
    encoding: string
    payloadBase64: string
    payloadSha256: string
}): Float32Array | Float64Array | null {
    if (item.sampleCount <= 0) return null
    try {
        return decodeFloatPayload(
            item.payloadBase64,
            item.encoding,
            item.sampleCount,
            item.payloadSha256,
        )
    } catch {
        return null
    }
}

/**
 * Преобразует ответ запроса графика в модель для отрисовки (F12).
 * При выбранной сборке с display график берётся из Data.display.series;
 * DISPLAY_BLOCKED даёт пустой график (причина показывается в состоянии).
 * Без display — сырой primary результат из inlineResults.
 * Чистая функция без React — покрывается юнит-тестами на мок-ответах API.
 */
export function mapGraphResponse(
    req: RequestState,
): {graphData: OperationsSpectrumSeries | null; yLabel: string} {
    const fallback = {graphData: null, yLabel: 'Амплитуда'}
    if (!req.data || !req.kind) return fallback

    if (req.kind === 'series') {
        const item = (req.data as GetAcousticSeriesResponse).series[0]
        if (!item) return fallback
        const amplitudes = decodeSeriesItem(item)
        if (!amplitudes) return fallback
        return {
            graphData: toSpectrumSeries(item.axis, amplitudes),
            // acsMode=7 — готовый фазовый спектр, значения в градусах (F12)
            yLabel: item.acsMode === 7 ? 'Фаза, град' : 'Амплитуда',
        }
    }

    if (req.kind === 'dsp') {
        const response = req.data as RunDspAssemblyResponse
        const display = response.display
        if (display) {
            if (display.status === 'DISPLAY_BLOCKED') return fallback
            const item = display.series?.[0]
            if (!item) return fallback
            const amplitudes = decodeSeriesItem(item)
            if (!amplitudes) return fallback
            return {
                graphData: toSpectrumSeries(item.axis, amplitudes),
                yLabel: DISPLAY_Y_LABELS[display.kind] ?? 'Амплитуда',
            }
        }
        // display не запрошен — сырой primary результат из inlineResults
        const result = response.results[0]
        const inline = response.inlineResults[0]
        if (response.status !== 'PREVIEW_READY' || !result || !inline) return fallback
        const amplitudes = decodeSeriesItem(inline.values)
        if (!amplitudes) return fallback
        return {
            graphData: toSpectrumSeries(result.axis, amplitudes),
            yLabel: result.acsType === 1 ? 'Амплитуда, спектр' : 'Амплитуда',
        }
    }

    const response = req.data as GetDspVisualizationResponse
    const item = response.series[0]
    if (!item) return fallback
    const amplitudes = decodeSeriesItem(item)
    if (!amplitudes) return fallback
    return {
        graphData: toSpectrumSeries(item.axis, amplitudes),
        yLabel: DISPLAY_Y_LABELS[response.kind] ?? 'Амплитуда',
    }
}

/** Извлекает ключевые поля состояния из ответа запроса, включая display (F12). */
export function mapStateInfo(kind: RequestKind, data: unknown): StateInfo {
    if (kind === 'dsp') {
        const r = data as RunDspAssemblyResponse
        return {
            status: r.status,
            runId: r.runId,
            cacheRetained: r.cacheRetained,
            saveSupported: r.saveSupported,
            failuresCount: r.failures.length,
            displayStatus: r.display?.status ?? null,
            displayReason:
                r.display?.status === 'DISPLAY_BLOCKED' ? (r.display.reason ?? null) : null,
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
