import {graphic, type EChartsType} from 'echarts/core'

import {
    spectrumOverlayOptions,
    type SpectrumOverviewCurve,
    type SpectrumOverviewMarkers,
} from '../model/spectrum-display'
import type {getSpectrumOverviewLayout} from '../utils/spectrum-overview-layout'

/** Обновляет только линии маркеров, не прогоняя заново данные через ECharts. */
export function createSpectrumOverviewMarkers(chart: EChartsType) {
    const lines: graphic.Line[] = []

    return (
        curves: SpectrumOverviewCurve[],
        {grid, xStep, yStep}: ReturnType<typeof getSpectrumOverviewLayout>,
        {left, right, selectingRight}: SpectrumOverviewMarkers,
    ) => {
        const bottom = chart.getHeight() - grid.bottom
        let used = 0

        function lineAt(x: number, y1: number, y2: number, active: boolean) {
            let line = lines[used++]
            if (!line) {
                line = new graphic.Line({...spectrumOverlayOptions, style: {stroke: '#ff0000'}})
                lines.push(line)
                chart.getZr().add(line)
            }
            line.z = 3 + curves.length
            line.setStyle({lineDash: active ? [] : [4, 3], lineWidth: 2})
            line.setShape({x1: x, x2: x, y1, y2})
            line.show()
        }

        for (const [frequency, active] of [
            [left, !selectingRight],
            [right, selectingRight],
        ] as const) {
            if (frequency === undefined) continue
            const x = chart.convertToPixel({xAxisIndex: 0}, frequency)
            if (
                typeof x !== 'number' ||
                !Number.isFinite(x) ||
                !chart.containPixel({gridIndex: 0}, [x, (grid.top + bottom) / 2])
            )
                continue
            lineAt(x, grid.top, bottom, active)

            const front = curves[0]
            const origin = front?.data[0]?.[0]
            const end = front?.data.at(-1)?.[0]
            if (
                front &&
                origin !== undefined &&
                end !== undefined &&
                frequency >= origin &&
                frequency <= end
            ) {
                const amplitude = front.data[Math.round((frequency - origin) / front.step)]?.[1]
                const y =
                    amplitude == null ? undefined : chart.convertToPixel({yAxisIndex: 0}, amplitude)
                if (typeof y === 'number' && Number.isFinite(y) && y >= grid.top && y <= bottom) {
                    let horizontal = lines[used++]
                    if (!horizontal) {
                        horizontal = new graphic.Line({
                            ...spectrumOverlayOptions,
                            style: {stroke: '#ff0000'},
                        })
                        lines.push(horizontal)
                        chart.getZr().add(horizontal)
                    }
                    horizontal.z = 3 + curves.length
                    horizontal.setStyle({lineDash: active ? [] : [4, 3], lineWidth: 1})
                    horizontal.setShape({x1: grid.left, x2: x, y1: y, y2: y})
                    horizontal.show()
                }
            }

            if (!xStep) continue
            for (let index = 1; index < curves.length; index++) {
                const curve = curves[index]!
                const origin = curve.data[0]?.[0]
                const end = curve.data.at(-1)?.[0]
                if (
                    origin === undefined ||
                    end === undefined ||
                    frequency < origin ||
                    frequency > end
                )
                    continue
                const amplitude = curve.data[Math.round((frequency - origin) / curve.step)]?.[1]
                if (amplitude == null) continue
                const y = chart.convertToPixel({yAxisIndex: 0}, amplitude)
                if (typeof y !== 'number' || !Number.isFinite(y)) continue
                const curveBottom = bottom + yStep * index
                lineAt(
                    x + xStep * index,
                    curveBottom,
                    Math.min(curveBottom, Math.max(grid.top, y) + yStep * index),
                    active,
                )
            }
        }
        for (let index = used; index < lines.length; index++) lines[index]?.hide()
    }
}
