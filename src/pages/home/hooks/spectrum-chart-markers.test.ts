import {expect, test, vi} from 'vitest'

import {createSpectrumChartMarkers} from './spectrum-chart-markers'

const shapes = vi.hoisted(
    () => [] as {hide: ReturnType<typeof vi.fn>; show: ReturnType<typeof vi.fn>}[],
)

vi.mock('echarts/core', () => {
    class Shape {
        hide = vi.fn<() => void>()
        show = vi.fn<() => void>()
        setShape = vi.fn<() => void>()
        setStyle = vi.fn<() => void>()
        constructor() {
            shapes.push(this)
        }
    }
    return {graphic: {Line: Shape, Circle: Shape}}
})

test('точка сигнала скрывается за границами ряда без скрытия вертикального маркера', () => {
    shapes.length = 0
    const chart = {
        getZr: () => ({add: vi.fn<() => void>()}),
        getHeight: () => 100,
        convertToPixel: (_axis: unknown, value: number) => value,
        containPixel: () => true,
    }
    const draw = createSpectrumChartMarkers(
        chart as unknown as Parameters<typeof createSpectrumChartMarkers>[0],
        {axisUnit: 'ms', origin: 1, step: 2, amplitudes: new Float32Array([10, 20])},
        {top: 0, bottom: 0, left: 0},
        '#000',
        true,
    )
    const [line, point] = shapes
    expect(line).toBeDefined()
    expect(point).toBeDefined()
    draw(0.9, undefined, false)
    draw(3.1, undefined, false)
    expect(line!.show).toHaveBeenCalledTimes(2)
    expect(point!.hide).toHaveBeenCalledTimes(2)
    draw(1, undefined, false)
    draw(3, undefined, false)
    expect(point!.show).toHaveBeenCalledTimes(2)
})

test('точка ближайшего отсчёта скрывается за видимой шкалой сигнала', () => {
    shapes.length = 0
    const chart = {
        getZr: () => ({add: vi.fn<() => void>()}),
        getHeight: () => 100,
        convertToPixel: (_axis: unknown, value: number) => value,
        containPixel: (_grid: unknown, [x]: [number, number]) => x >= 2.4 && x <= 3.2,
    }
    const draw = createSpectrumChartMarkers(
        chart as unknown as Parameters<typeof createSpectrumChartMarkers>[0],
        {axisUnit: 'ms', origin: 0, step: 2, amplitudes: Float32Array.of(10, 20, 30)},
        {top: 0, bottom: 0, left: 0},
        '#000',
        true,
    )
    const [line, point] = shapes
    draw(3.2, undefined, false)
    expect(line!.show).toHaveBeenCalledOnce()
    expect(point!.hide).toHaveBeenCalledOnce()
})
