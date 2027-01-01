import type {CustomSeriesOption} from 'echarts/charts'

import type {SpectrumFill, SpectrumOverviewCurve} from '../model/spectrum-display'
import type {getSpectrumOverviewLayout} from './spectrum-overview-layout'
import {
    getSpectrumAmplitudeBounds,
    getSpectrumPointStep,
    sampleSpectrumPoints,
} from './spectrum-point-density'

type Render = NonNullable<CustomSeriesOption['renderItem']>
type Group = Extract<NonNullable<ReturnType<Render>>, {type: 'group'}>
type Graphic = NonNullable<Group['children']>[number]
type Layout = ReturnType<typeof getSpectrumOverviewLayout>
type Point = [number, number]

function getRect(coord: Parameters<Render>[0]['coordSys']) {
    if (coord.type !== 'cartesian2d') return undefined
    return coord as {type: 'cartesian2d'; x: number; y: number; width: number; height: number}
}

function getRearGrid(x: number, y: number, width: number, height: number): Point[][] {
    if (width < 24 || height < 24) return []

    const rows = Math.max(1, Math.round(height / 56))
    const cell = height / rows
    const lines: Point[][] = []
    for (let offset = cell; offset < width; offset += cell) {
        lines.push([
            [x + offset, y],
            [x + offset, y + height],
        ])
    }
    for (let row = 1; row < rows; row++) {
        const rowY = y + row * cell
        lines.push([
            [x, rowY],
            [x + width, rowY],
        ])
    }
    return lines
}

function strokeOutline(points: Point[], stroke: string): Graphic {
    return {type: 'polyline', shape: {points}, style: {fill: 'none', stroke, lineWidth: 1}}
}

/** Рисует сетку на задней плоскости XY и рёбра каскада за линиями спектров. */
export function getSpectrumDepthFrame({xStep, yStep}: Layout, count: number): CustomSeriesOption[] {
    if (xStep === 0) return []
    return [
        {
            id: 'overview-depth-frame',
            type: 'custom',
            silent: true,
            z: 1,
            encode: {x: -1, y: -1},
            data: [0],
            renderItem: ({coordSys}) => {
                const rect = getRect(coordSys)
                if (!rect) return
                const {x, y, width, height} = rect
                const dx = xStep * (count - 1)
                const dy = yStep * (count - 1)
                const right = x + width
                const bottom = y + height
                const edges: Point[][] = [
                    [
                        [x, y],
                        [x + dx, y + dy],
                        [right + dx, y + dy],
                        [right + dx, bottom + dy],
                        [right, bottom],
                    ],
                    [
                        [x, bottom],
                        [x + dx, bottom + dy],
                        [right + dx, bottom + dy],
                    ],
                    [
                        [x + dx, y + dy],
                        [x + dx, bottom + dy],
                    ],
                ]
                return {
                    type: 'group',
                    children: [
                        ...getRearGrid(x + dx, y + dy, width, height).map((points) =>
                            strokeOutline(points, '#d0d5dd'),
                        ),
                        ...edges.map((points) => strokeOutline(points, '#98a2b3')),
                    ],
                }
            },
        },
    ]
}

function pointsInPlot(
    data: SpectrumOverviewCurve['data'],
    coord: Parameters<Render>[1]['coord'],
    left: number,
    width: number,
) {
    if (data.length < 2) return data
    const firstX = coord([data[0]![0], 0])[0]
    const lastX = coord([data.at(-1)![0], 0])[0]
    if (firstX === undefined || lastX === undefined || lastX <= firstX) return data
    if (lastX < left || firstX > left + width) return []

    const pixelsPerPoint = (lastX - firstX) / (data.length - 1)
    const start = Math.max(0, Math.floor((left - firstX) / pixelsPerPoint))
    const end = Math.min(data.length - 1, Math.ceil((left + width - firstX) / pixelsPerPoint))
    const visible = start === 0 && end === data.length - 1 ? data : data.slice(start, end + 1)
    return sampleSpectrumPoints(visible, getSpectrumPointStep(visible.length, width))
}

function curvePaths(
    data: SpectrumOverviewCurve['data'],
    color: string,
    coord: Parameters<Render>[1]['coord'],
    fill: SpectrumFill,
    background: string,
): Graphic[] {
    const shapeColor = fill === 'Заливка цветом' ? color : background
    const paths: Graphic[] = []
    const baseline = coord([0, 0])[1]
    let points: Point[] = []

    function flush() {
        const first = points[0]
        const last = points.at(-1)
        if (!first || !last) return
        if (first === last) {
            paths.push({
                type: 'circle',
                shape: {cx: first[0], cy: first[1], r: 2},
                style: {fill: color},
            })
        } else {
            if (fill !== 'Без заливки' && baseline !== undefined) {
                paths.push({
                    type: 'polygon',
                    shape: {points: [[first[0], baseline], ...points, [last[0], baseline]]},
                    style: {fill: shapeColor},
                })
            }
            paths.push({
                type: 'polyline',
                shape: {points},
                style: {fill: 'none', stroke: color, lineWidth: 1.5},
            })
        }
        points = []
    }

    for (const [frequency, amplitude] of data) {
        if (amplitude === null) {
            flush()
        } else {
            const point = coord([frequency, amplitude])
            if (point[0] !== undefined && point[1] !== undefined) points.push([point[0], point[1]])
        }
    }
    flush()
    return paths
}

/** Рисует ряд с собственным смещением и заливкой до его нулевой линии. */
export function getSpectrumDepthSeries(
    curves: SpectrumOverviewCurve[],
    {xStep, yStep}: Layout,
    fill: SpectrumFill,
    background: string,
) {
    return curves.map<CustomSeriesOption>((curve, index) => {
        const {min, max} = getSpectrumAmplitudeBounds(curve.data)

        return {
            id: curve.key,
            type: 'custom',
            silent: true,
            z: 2 + curves.length - index,
            encode: {x: [0, 1], y: [2, 3]},
            data: [[curve.data[0]?.[0], curve.data.at(-1)?.[0], min, max]],
            renderItem: ({coordSys}, api) => {
                const rect = getRect(coordSys)
                if (!rect) return
                const {x, y, width, height} = rect
                const coord = (point: number[]) => api.coord(point)
                const data = pointsInPlot(curve.data, coord, x, width)
                const children = curvePaths(data, curve.color, coord, fill, background)
                if (!children.length) return
                const baseline = fill !== 'Без заливки' ? api.coord([0, 0])[1] : undefined
                if (baseline !== undefined) {
                    children.unshift({
                        type: 'line',
                        shape: {x1: x, x2: x + width, y1: baseline, y2: baseline},
                        style: {stroke: curve.color},
                    })
                }
                return {
                    type: 'group',
                    x: xStep * index,
                    y: yStep * index,
                    clipPath: {type: 'rect', shape: {x, y, width, height}},
                    children,
                }
            },
        }
    })
}
