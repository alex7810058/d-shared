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

export interface GraphResponseModel {
    graphData: OperationsSpectrumSeries | null
    yLabel: string
    error: Error | null
}

type GraphAxis = {
    origin?: number | null
    step?: number | null
    unit?: string | null
}

function asError(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error))
}

function isSeriesAxisUnit(unit: string): unit is OperationsSeriesAxisUnit {
    return unit === 'Hz' || unit === 'ms' || unit === 's' || unit === 'sample'
}

export function toSpectrumSeries(
    axis: GraphAxis,
    amplitudes: Float32Array | Float64Array,
): OperationsSpectrumSeries {
    const unit = axis.unit ?? 'sample'
    if (!isSeriesAxisUnit(unit)) {
        throw new Error(`Неподдерживаемая единица оси графика: ${unit}`)
    }
    const origin = axis.origin ?? 0
    const step = axis.step ?? 1
    if (!Number.isFinite(origin) || !Number.isFinite(step) || step <= 0) {
        throw new Error('Некорректная ось графика')
    }
    return {axisUnit: unit, origin, step, amplitudes}
}

function decodeSeriesItem(item: {
    sampleCount: number
    encoding: string
    payloadBase64: string
}): Float32Array | Float64Array | null {
    const amplitudes = decodeFloatPayload(item.payloadBase64, item.encoding, item.sampleCount)
    return amplitudes.length === 0 ? null : amplitudes
}

function graphError(message: string): GraphResponseModel {
    return {graphData: null, yLabel: 'Амплитуда', error: new Error(message)}
}

function selectDisplaySeries(
    response: RunDspAssemblyResponse,
    series: NonNullable<RunDspAssemblyResponse['display']>['series'],
) {
    const items = series ?? []
    if (items.length === 1) return items[0]
    if (items.length === 0 || response.results.length !== 1) return null
    const resultIndex = response.results[0]?.resultIndex
    if (resultIndex === undefined) return null
    const matches = items.filter((item) => item.resultIndices?.includes(resultIndex))
    return matches.length === 1 ? matches[0] : null
}

export function mapGraphResponse(req: RequestState): GraphResponseModel {
    const fallback: GraphResponseModel = {graphData: null, yLabel: 'Амплитуда', error: null}
    if (req.error) return {...fallback, error: req.error}
    if (!req.data || !req.kind) return fallback

    try {
        if (req.kind === 'series') {
            const response = req.data as GetAcousticSeriesResponse
            if (response.seriesCount !== 1 || response.series.length !== 1) {
                return graphError('Сервер вернул неоднозначный набор акустических рядов')
            }
            const item = response.series[0]
            if (!item) return fallback
            const amplitudes = decodeSeriesItem(item)
            if (!amplitudes) return fallback
            if (!item.axis.available) {
                if (item.acsType !== 2) {
                    return graphError(item.axis.reason ?? 'Частотная ось недоступна')
                }
                return {
                    graphData: toSpectrumSeries(
                        {unit: 'sample', origin: 0, step: 1},
                        amplitudes,
                    ),
                    yLabel: 'Амплитуда',
                    error: null,
                }
            }
            return {
                graphData: toSpectrumSeries(item.axis, amplitudes),
                yLabel: item.acsMode === 7 ? 'Фаза, град' : 'Амплитуда',
                error: null,
            }
        }

        if (req.kind === 'dsp') {
            const response = req.data as RunDspAssemblyResponse
            const display = response.display
            if (display) {
                if (display.status === 'DISPLAY_BLOCKED') return fallback
                if (
                    display.seriesCount !== undefined &&
                    display.seriesCount !== (display.series?.length ?? 0)
                ) {
                    return graphError('DISPLAY_READY содержит неполный набор series')
                }
                const item = selectDisplaySeries(response, display.series)
                if (!item) return graphError('DISPLAY_READY содержит неоднозначный набор series')
                const amplitudes = decodeSeriesItem(item)
                if (!amplitudes) return fallback
                return {
                    graphData: toSpectrumSeries(item.axis, amplitudes),
                    yLabel: DISPLAY_Y_LABELS[display.kind] ?? 'Амплитуда',
                    error: null,
                }
            }
            if (response.status !== 'PREVIEW_READY') {
                return graphError(
                    response.failures[0]?.reason ?? `DSP-запрос завершился со статусом ${response.status}`,
                )
            }
            if (response.results.length !== 1 || response.inlineResults.length !== 1) {
                return graphError('DSP-ответ содержит неоднозначный primary-результат')
            }
            const result = response.results[0]
            const inline = response.inlineResults[0]
            if (!result || !inline || inline.resultIndex !== result.resultIndex) {
                return graphError('DSP-ответ содержит несогласованный primary-результат')
            }
            const amplitudes = decodeSeriesItem(inline.values)
            if (!amplitudes) return fallback
            return {
                graphData: toSpectrumSeries(result.axis, amplitudes),
                yLabel: result.acsType === 1 ? 'Амплитуда, спектр' : 'Амплитуда',
                error: null,
            }
        }

        const response = req.data as GetDspVisualizationResponse
        if (response.seriesCount !== 1 || response.series.length !== 1) {
            return graphError('Сервер вернул неоднозначный набор visualization series')
        }
        const item = response.series[0]
        if (!item) return fallback
        const amplitudes = decodeSeriesItem(item)
        if (!amplitudes) return fallback
        return {
            graphData: toSpectrumSeries(item.axis, amplitudes),
            yLabel: DISPLAY_Y_LABELS[response.kind] ?? 'Амплитуда',
            error: null,
        }
    } catch (error) {
        return {...fallback, error: asError(error)}
    }
}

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
