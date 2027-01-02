import {describe, expect, test} from 'vitest'

import {
    float64Payload,
    makeAcousticSeriesItem,
    makeAcousticSeriesResponse,
    makeDisplaySeriesItem,
    makeDspResponse,
    makeDspResult,
    makeInlineResult,
    makeVisualizationResponse,
} from '../Tests/fixtures'
import type {RequestKind, RequestState} from './calculations-graph'
import {mapGraphResponse, mapStateInfo, toSpectrumSeries} from './calculations-graph-response'

function responseRequest(kind: RequestKind, data: unknown): RequestState {
    return {isPending: false, kind, data, error: null}
}

function amplitudes(model: ReturnType<typeof mapGraphResponse>): number[] {
    return Array.from(model.graphData?.amplitudes ?? [])
}

describe('graph response mapping', () => {
    test('декодирует float64 series и сохраняет физическую ось', () => {
        const model = mapGraphResponse(
            responseRequest('series', makeAcousticSeriesResponse()),
        )

        expect(model.error).toBeNull()
        expect(model.graphData).toMatchObject({axisUnit: 'ms', origin: 0, step: 1})
        expect(amplitudes(model)).toEqual([1, 2])
    })

    test('для signal с unavailable axis использует sample axis', () => {
        const response = makeAcousticSeriesResponse({
            series: [
                makeAcousticSeriesItem({axis: {available: false, reason: 'нет оси'}}),
            ],
        })
        const model = mapGraphResponse(responseRequest('series', response))

        expect(model.error).toBeNull()
        expect(model.graphData?.axisUnit).toBe('sample')
    })

    test('для spectrum с unavailable axis возвращает причину', () => {
        const response = makeAcousticSeriesResponse({
            series: [
                makeAcousticSeriesItem({
                    acsType: 1,
                    axis: {available: false, reason: 'частотная ось недоступна'},
                }),
            ],
        })
        const model = mapGraphResponse(responseRequest('series', response))

        expect(model.graphData).toBeNull()
        expect(model.error?.message).toBe('частотная ось недоступна')
    })

    test('преобразует повреждённый payload в model error', () => {
        const response = makeAcousticSeriesResponse({
            series: [makeAcousticSeriesItem({payloadBase64: float64Payload([1])})],
        })
        const model = mapGraphResponse(responseRequest('series', response))

        expect(model.graphData).toBeNull()
        expect(model.error?.message).toContain('Invalid payload length')
    })

    test('читает DISPLAY_READY из Data.display.series', () => {
        const response = makeDspResponse({
            display: {
                status: 'DISPLAY_READY',
                kind: 'signal',
                seriesCount: 1,
                series: [makeDisplaySeriesItem()],
            },
        })
        const model = mapGraphResponse(responseRequest('dsp', response))

        expect(model.error).toBeNull()
        expect(model.yLabel).toBe('Амплитуда')
        expect(amplitudes(model)).toEqual([1, 2])
    })

    test('DISPLAY_BLOCKED не создаёт graph и не подменяет raw result', () => {
        const response = makeDspResponse({
            status: 'BLOCKED',
            display: {status: 'DISPLAY_BLOCKED', kind: 'signal', reason: 'Нет фазы'},
        })
        const model = mapGraphResponse(responseRequest('dsp', response))

        expect(model.graphData).toBeNull()
        expect(model.error).toBeNull()
        expect(mapStateInfo('dsp', response)).toMatchObject({
            displayStatus: 'DISPLAY_BLOCKED',
            displayReason: 'Нет фазы',
        })
    })

    test('raw primary result читается только из согласованной inline пары', () => {
        const response = makeDspResponse({
            resultCount: 1,
            results: [makeDspResult()],
            inlineResults: [makeInlineResult()],
        })
        const model = mapGraphResponse(responseRequest('dsp', response))

        expect(model.error).toBeNull()
        expect(amplitudes(model)).toEqual([1, 2])
    })

    test('не выбирает произвольно первый элемент неоднозначного display', () => {
        const response = makeDspResponse({
            display: {
                status: 'DISPLAY_READY',
                kind: 'signal',
                series: [makeDisplaySeriesItem(), makeDisplaySeriesItem()],
            },
        })
        const model = mapGraphResponse(responseRequest('dsp', response))

        expect(model.graphData).toBeNull()
        expect(model.error?.message).toContain('неоднозначный')
    })

    test('standalone visualization использует own axis и label', () => {
        const model = mapGraphResponse(
            responseRequest('visualization', makeVisualizationResponse()),
        )

        expect(model.error).toBeNull()
        expect(model.yLabel).toBe('Амплитуда, спектр')
        expect(model.graphData?.axisUnit).toBe('Hz')
    })
})

test('toSpectrumSeries отклоняет неподдерживаемую ось', () => {
    expect(() => toSpectrumSeries({unit: 'degree', origin: 0, step: 1}, new Float64Array([1]))).toThrow(
        'Неподдерживаемая единица оси',
    )
})
