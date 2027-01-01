import {graphic, type EChartsType} from 'echarts/core'

import {spectrumOverlayOptions, type SpectrumHarmonicLine} from '../model/spectrum-display'

/** Создаёт слой линий гармоник, который обновляется без перестроения спектра. */
export function createSpectrumHarmonicsRenderer(chart: EChartsType) {
    const graphics: Array<{line: graphic.Line; label?: graphic.Text}> = []
    return (
        harmonics: SpectrumHarmonicLine[],
        grid: {top: number; bottom: number},
        relativeToHz?: number,
        harmonicsColor = '#0080c0',
    ) => {
        const bottom = chart.getHeight() - grid.bottom
        const labelLineHeight = 14
        const labelHeight = 2 * labelLineHeight
        const labelRowHeight = labelHeight + 4
        const available = bottom - grid.top - 2
        const labelRows = Array.from(
            {
                length: Math.min(
                    3,
                    Math.max(0, 1 + Math.floor((available - labelHeight) / labelRowHeight)),
                ),
            },
            () => [] as Array<{left: number; right: number}>,
        )
        let used = 0
        for (const harmonic of harmonics) {
            if (
                !Number.isFinite(harmonic.frequencyHz) ||
                harmonic.frequencyHz <= 0 ||
                (relativeToHz !== undefined &&
                    (!Number.isFinite(relativeToHz) || relativeToHz <= 0))
            )
                continue
            const coordinate = harmonic.frequencyHz / (relativeToHz ?? 1)
            const x = chart.convertToPixel({xAxisIndex: 0}, coordinate)
            if (
                typeof x !== 'number' ||
                !Number.isFinite(x) ||
                !chart.containPixel({gridIndex: 0}, [x, (grid.top + bottom) / 2])
            )
                continue
            let item = graphics[used]
            if (!item) {
                item = {line: new graphic.Line({...spectrumOverlayOptions, z: 3})}
                graphics[used] = item
                chart.getZr().add(item.line)
            }
            used++
            const {line} = item
            const color = harmonic.color ?? harmonicsColor
            line.setStyle({stroke: color, lineWidth: 1, lineDash: harmonic.dashed ? [4, 3] : []})
            line.setShape({x1: x, x2: x, y1: grid.top, y2: bottom})
            line.show()
            item.label?.hide()
            if (!harmonic.label || labelRows.length === 0) continue
            if (!item.label) {
                item.label = new graphic.Text({...spectrumOverlayOptions, z: 4})
                chart.getZr().add(item.label)
            }
            const {label} = item
            label.setStyle({
                text: harmonic.label,
                fill: color,
                font: '12px sans-serif',
                lineHeight: labelLineHeight,
            })
            const width = Math.ceil(label.getBoundingRect().width)
            const chartRight = chart.getWidth() - 2
            if (width > chartRight) continue
            const left = x + 2 + width <= chartRight ? x + 2 : Math.max(0, x - 2 - width)
            const right = left + width
            const row = labelRows.findIndex((ranges) =>
                ranges.every((range) => right + 4 <= range.left || left >= range.right + 4),
            )
            if (row === -1) continue
            labelRows[row]?.push({left, right})
            label.attr({x: left, y: grid.top + 2 + row * labelRowHeight})
            label.show()
        }
        for (let index = used; index < graphics.length; index++) {
            graphics[index]?.line.hide()
            graphics[index]?.label?.hide()
        }
    }
}
