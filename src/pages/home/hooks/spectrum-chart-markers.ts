import {graphic, type init} from 'echarts/core'

import type {SpectrumSeries} from '../model/spectra'
import {spectrumOverlayOptions} from '../model/spectrum-display'

/** Создаёт линии и точки маркеров поверх графика и обновляет их видимые позиции. */
export function createSpectrumChartMarkers(
    chart: ReturnType<typeof init>,
    series: SpectrumSeries,
    grid: {top: number; bottom: number; left: number},
    color: string,
    isSignal: boolean,
) {
    const markerColor = isSignal ? color : '#ff0000'
    function createMarker(horizontal?: graphic.Line) {
        const line = new graphic.Line({
            ...spectrumOverlayOptions,
            z: 100,
            style: {stroke: markerColor, lineWidth: isSignal ? 1 : 2},
        })
        const point = new graphic.Circle({
            ...spectrumOverlayOptions,
            z: 101,
            style: {fill: markerColor},
        })
        chart.getZr().add(line)
        chart.getZr().add(point)
        return (coordinate: number | undefined, fixed = false) => {
            if (coordinate === undefined) {
                line.hide()
                point.hide()
                horizontal?.hide()
                return
            }
            const x = chart.convertToPixel({xAxisIndex: 0}, coordinate)
            const bottom = chart.getHeight() - grid.bottom
            if (
                typeof x !== 'number' ||
                !Number.isFinite(x) ||
                (series.amplitudes.length > 1 &&
                    !chart.containPixel({gridIndex: 0}, [x, (grid.top + bottom) / 2]))
            ) {
                line.hide()
                point.hide()
                horizontal?.hide()
                return
            }
            line.setStyle({lineDash: fixed ? [4, 3] : []})
            line.setShape({x1: x, x2: x, y1: grid.top, y2: bottom})
            line.show()
            const sampleIndex = Math.round((coordinate - series.origin) / series.step)
            const withinSignal =
                !isSignal ||
                (coordinate >= series.origin &&
                    coordinate <= series.origin + (series.amplitudes.length - 1) * series.step)
            const amplitude = withinSignal ? series.amplitudes[sampleIndex] : undefined
            const sampleCoordinate = series.origin + sampleIndex * series.step
            const sampleX =
                sampleCoordinate === coordinate
                    ? x
                    : chart.convertToPixel({xAxisIndex: 0}, sampleCoordinate)
            const y =
                typeof amplitude === 'number' && Number.isFinite(amplitude)
                    ? chart.convertToPixel({yAxisIndex: 0}, amplitude)
                    : undefined
            if (
                typeof y !== 'number' ||
                !Number.isFinite(y) ||
                typeof sampleX !== 'number' ||
                !Number.isFinite(sampleX) ||
                (isSignal
                    ? !chart.containPixel({gridIndex: 0}, [sampleX, y])
                    : series.amplitudes.length > 1 &&
                      (y < grid.top ||
                          y > bottom ||
                          (sampleCoordinate !== coordinate &&
                              !chart.containPixel({gridIndex: 0}, [
                                  sampleX,
                                  (grid.top + bottom) / 2,
                              ]))))
            ) {
                point.hide()
                horizontal?.hide()
                return
            }
            point.setShape({cx: sampleX, cy: y, r: fixed ? 3 : 4})
            point.show()
            horizontal?.setShape({x1: grid.left, x2: x, y1: y, y2: y})
            horizontal?.show()
        }
    }

    function createHorizontal() {
        return isSignal
            ? undefined
            : new graphic.Line({
                  ...spectrumOverlayOptions,
                  z: 100,
                  style: {stroke: markerColor, lineWidth: 1},
              })
    }
    const leftHorizontal = createHorizontal()
    const rightHorizontal = createHorizontal()
    const left = createMarker(leftHorizontal)
    const right = createMarker(rightHorizontal)
    if (leftHorizontal) chart.getZr().add(leftHorizontal)
    if (rightHorizontal) chart.getZr().add(rightHorizontal)
    return (
        leftCoordinate: number | undefined,
        rightCoordinate: number | undefined,
        selectingRight: boolean,
    ) => {
        left(leftCoordinate, selectingRight)
        right(rightCoordinate, !selectingRight)
    }
}
