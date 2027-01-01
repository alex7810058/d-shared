import {CustomChart} from 'echarts/charts'
import {GridComponent} from 'echarts/components'
import {init, use} from 'echarts/core'
import {SVGRenderer} from 'echarts/renderers'
import {expect, test, vi} from 'vitest'

import type {SpectrumOverviewCurve} from '../model/spectrum-display'
import {getSpectrumDepthFrame, getSpectrumDepthSeries} from './spectrum-overview-display'
import {getSpectrumOverviewLayout, orderSpectrumOverviewCurves} from './spectrum-overview-layout'

test('сохраняет заданный шаг для двух спектров и сжимает его для множества', () => {
    const two = getSpectrumOverviewLayout('3D', 12, 2, 640, 320)
    const many = getSpectrumOverviewLayout('3D', 12, 20, 640, 320)
    const single = getSpectrumOverviewLayout('3D', 12, 1, 640, 320)

    expect(two).toMatchObject({xStep: 12, yStep: -12})
    expect(many.xStep).toBeGreaterThan(0)
    expect(many.xStep).toBeLessThan(12)
    expect(many.yStep).toBe(-many.xStep)
    expect(single).toMatchObject({xStep: 0, yStep: 0})
})

test('каскад оставляет место для передней кривой даже при узкой области', () => {
    const narrow = getSpectrumOverviewLayout('3D', 50, 3, 150, 110)
    const tinyFlat = getSpectrumOverviewLayout('2D', 12, 3, 92, 60)
    const raised = getSpectrumOverviewLayout('Поднятый', 12, 3, 400, 320)
    const flat = getSpectrumOverviewLayout('2D', 12, 3, 400, 320)

    expect(raised).toMatchObject({xStep: 0, yStep: -12})
    expect(raised.grid.right).toBe(flat.grid.right)
    expect(narrow.grid.left + narrow.grid.right).toBeLessThan(150)
    expect(narrow.grid.top + narrow.grid.bottom).toBeLessThan(110)
    expect(tinyFlat.grid.left + tinyFlat.grid.right).toBeLessThan(92)
    expect(tinyFlat.grid.top + tinyFlat.grid.bottom).toBeLessThan(60)
})

test('выбранная кривая становится передней, остальные сохраняют порядок', () => {
    const curves = [{key: 'a'}, {key: 'b'}, {key: 'c'}]
    expect(orderSpectrumOverviewCurves(curves, 'b').map(({key}) => key)).toEqual(['b', 'a', 'c'])
    expect(orderSpectrumOverviewCurves(curves, 'не загружена')).toEqual(curves)
})

test('прореживает нижний 2D-спектр без заливки и возвращает отсчёты при увеличении', () => {
    use([CustomChart, GridComponent, SVGRenderer])
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const width = 400
    const height = 320
    const chart = init(null, undefined, {renderer: 'svg', ssr: true, width, height})
    const layout = getSpectrumOverviewLayout('2D', 12, 1, width, height)
    const data: SpectrumOverviewCurve['data'] = Array.from({length: 650}, (_, index) => [index, 1])
    data[16] = [16, 60]
    data[17] = [17, -99]
    const curves = [{key: 'active', color: '#123456', step: 1, data}]
    const readLine = () => {
        const svg = new DOMParser().parseFromString(chart.renderToSVGString(), 'image/svg+xml')
        return (
            svg
                .querySelector('polyline[stroke="#123456"]')
                ?.getAttribute('points')
                ?.match(/[^\s,]+/g)
                ?.map(Number) ?? []
        )
    }

    try {
        chart.setOption({
            animation: false,
            grid: layout.grid,
            xAxis: {type: 'value', min: 'dataMin', max: 'dataMax'},
            yAxis: {type: 'value'},
            series: getSpectrumDepthSeries(curves, layout, 'Без заливки', '#eeeeee'),
        })
        const overview = readLine()
        expect(overview).toHaveLength(325 * 2)
        expect(
            Math.abs(overview[16]! - (chart.convertToPixel({xAxisIndex: 0}, 17) as number)),
        ).toBeLessThan(0.11)
        expect(
            Math.abs(overview[17]! - (chart.convertToPixel({yAxisIndex: 0}, -99) as number)),
        ).toBeLessThan(0.11)

        chart.setOption({xAxis: {min: 0, max: 100}})
        expect(readLine()).toHaveLength(101 * 2)

        chart.setOption({
            series: getSpectrumDepthSeries(curves, layout, 'Заливка цветом', '#eeeeee'),
        })
        expect(chart.renderToSVGString()).toContain('stroke="#123456"')
        chart.setOption({xAxis: {min: 700, max: 800}})
        expect(chart.renderToSVGString()).not.toContain('stroke="#123456"')
    } finally {
        chart.dispose()
        canvas.mockRestore()
    }
})

test.each([
    {width: 400, height: 320},
    {width: 1050, height: 480},
])('отрисовывает каскад с квадратной сеткой при размере $width × $height', ({width, height}) => {
    use([CustomChart, GridComponent, SVGRenderer])
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const chart = init(null, undefined, {renderer: 'svg', ssr: true, width, height})
    const curves: SpectrumOverviewCurve[] = [
        {
            key: 'front',
            color: '#123456',
            step: 5,
            data: [
                [10, 5],
                [15, 9],
                [20, 1],
            ],
        },
        {
            key: 'back',
            color: '#654321',
            step: 5,
            data: [
                [15, 4],
                [20, 10],
                [25, 2],
            ],
        },
    ]
    const layout = getSpectrumOverviewLayout('3D', 12, curves.length, width, height)
    try {
        for (const fill of ['Без заливки', 'Заливка фоном', 'Заливка цветом'] as const) {
            chart.setOption(
                {
                    animation: false,
                    grid: layout.grid,
                    xAxis: {type: 'value', min: 'dataMin', max: 'dataMax'},
                    yAxis: {type: 'value'},
                    series: [
                        ...getSpectrumDepthFrame(layout, curves.length),
                        ...getSpectrumDepthSeries(curves, layout, fill, '#eeeeee'),
                    ],
                },
                {notMerge: true},
            )
            expect(chart.convertFromPixel({xAxisIndex: 0}, layout.grid.left)).toBe(10)
            expect(chart.convertFromPixel({xAxisIndex: 0}, width - layout.grid.right)).toBe(25)
            const svg = new DOMParser().parseFromString(chart.renderToSVGString(), 'image/svg+xml')
            const paths = [...svg.querySelectorAll('path, polyline')]
            const front = paths.findIndex((path) => path.getAttribute('stroke') === '#123456')
            const back = paths.findIndex((path) => path.getAttribute('stroke') === '#654321')
            expect(back).toBeGreaterThanOrEqual(0)
            expect(front).toBeGreaterThan(back)
            expect(svg.querySelectorAll('[stroke="#98a2b3"]')).toHaveLength(3)
            const gridLines = [...svg.querySelectorAll('polyline[stroke="#d0d5dd"]')].map((line) =>
                (line.getAttribute('points') ?? '').split(/\s+/).map(Number),
            )
            const vertical = gridLines.filter(([x1, , x2]) => x1 === x2)
            const horizontal = gridLines.filter(([, y1, , y2]) => y1 === y2)
            expect(vertical.length).toBeGreaterThan(1)
            expect(horizontal.length).toBeGreaterThan(1)
            expect(vertical.length + horizontal.length).toBe(gridLines.length)
            const x1 = vertical[0]?.[0] ?? 0
            const y1 = horizontal[0]?.[1] ?? 0
            const rearLeft = layout.grid.left + layout.xStep
            const rearTop = layout.grid.top + layout.yStep
            const rearBottom = height - layout.grid.bottom + layout.yStep
            // Координаты полилиний в SVG округляются до десятой доли пикселя.
            expect(Math.abs(x1 - rearLeft - (y1 - rearTop))).toBeLessThan(0.11)
            for (const [, top, , bottom] of vertical) {
                expect(top).toBeCloseTo(rearTop, 1)
                expect(bottom).toBeCloseTo(rearBottom, 1)
            }
            for (const [left, , right] of horizontal) {
                expect(left).toBeCloseTo(rearLeft, 1)
                expect(right).toBeCloseTo(width - layout.grid.right + layout.xStep, 1)
            }
            const outlines = svg.querySelectorAll(
                'polyline[stroke="#98a2b3"], polyline[stroke="#123456"], polyline[stroke="#654321"]',
            )
            expect(outlines).toHaveLength(5)
            for (const outline of outlines) expect(outline.getAttribute('fill')).toBe('none')
            const transform = paths[back]?.closest('[transform]')?.getAttribute('transform')
            const offset = transform?.match(/^translate\(([^ ]+) ([^)]+)\)$/)
            expect(Number(offset?.[1])).toBeCloseTo(layout.xStep)
            expect(Number(offset?.[2])).toBeCloseTo(layout.yStep)
            const polygons = svg.querySelectorAll('polygon')
            expect(polygons).toHaveLength(fill === 'Без заливки' ? 0 : 2)
            if (fill === 'Без заливки') continue
            const frontFill = polygons.item(1)
            const fillStart = frontFill.getAttribute('points')?.match(/-?\d+(?:\.\d+)?/g)
            expect(Number(fillStart?.[1])).toBeCloseTo(
                chart.convertToPixel({yAxisIndex: 0}, 0) as number,
            )
            expect(
                svg.querySelectorAll(
                    fill === 'Заливка фоном' ? '[fill="#eeeeee"]' : '[fill="#123456"]',
                ),
            ).toHaveLength(fill === 'Заливка фоном' ? 2 : 1)
        }
    } finally {
        chart.dispose()
        canvas.mockRestore()
    }
})

test('подпись амплитуды помещается внутри нижнего графика при разной высоте', () => {
    use([CustomChart, GridComponent, SVGRenderer])
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    try {
        for (const height of [120, 180, 320]) {
            const chart = init(null, undefined, {renderer: 'svg', ssr: true, width: 640, height})
            chart.setOption({
                animation: false,
                grid: getSpectrumOverviewLayout('2D', 12, 1, 640, height).grid,
                xAxis: {type: 'value'},
                yAxis: {type: 'value', name: 'Амплитуда'},
                series: [],
            })
            const svg = new DOMParser().parseFromString(chart.renderToSVGString(), 'image/svg+xml')
            const name = [...svg.querySelectorAll('text')].find(
                (item) => item.textContent === 'Амплитуда',
            )
            expect(name).toBeDefined()
            const translate = name
                ?.getAttribute('transform')
                ?.match(/translate\(\s*[-\d.]+[ ,]+([-\d.]+)\s*\)/)
            const centerY = Number(translate?.[1]) + Number(name?.getAttribute('y'))
            expect(centerY).toBeGreaterThanOrEqual(6)
            chart.dispose()
        }
    } finally {
        canvas.mockRestore()
    }
})
