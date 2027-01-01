import {LineChart, type LineSeriesOption} from 'echarts/charts'
import {DataZoomInsideComponent, GridComponent} from 'echarts/components'
import {getInstanceByDom, init, use} from 'echarts/core'
import {CanvasRenderer} from 'echarts/renderers'
import {useEffect, useEffectEvent, useMemo, useRef, useState} from 'react'

import type {SignalCurve, SpectrumSeries} from '../model/spectra'
import type {SpectrumFill} from '../model/spectrum-display'
import type {SpectrumHarmonicLine} from '../model/spectrum-display'
import {getAcousticAxisStyle, getSpectrumFillColor} from '../utils/acoustic-axis-style'
import {panSpectrumRange} from '../utils/spectrum-pan'
import {
    getSpectrumAmplitudeBounds,
    getSpectrumPointStep,
    getVisiblePointRange,
    sampleSpectrumPoints,
} from '../utils/spectrum-point-density'
import {
    getSpectrumDetailIndices,
    getSpectrumPoints,
    isSpectrumCoordinateInRange,
} from '../utils/utils'
import {
    hasSpectrumAmplitudeZoomModifier,
    listenForSpectrumAmplitudeZoom,
} from './spectrum-amplitude-gestures'
import {createSpectrumChartMarkers} from './spectrum-chart-markers'
import {listenForSpectrumPan} from './spectrum-chart-pan'
import {observeSpectrumChartSize} from './spectrum-chart-resize'
import {createSpectrumHarmonicsRenderer} from './spectrum-harmonics'
import {useSignalViewport} from './useSignalViewport'
import {useSpectrumAmplitudeZoom} from './useSpectrumAmplitudeZoom'
import {useSpectrumAppearance} from './useSpectrumAppearance'
import {useSpectrumColors} from './useSpectrumColors'
import type {SpectrumScales} from './useSpectrumScales'

use([LineChart, GridComponent, DataZoomInsideComponent, CanvasRenderer])

const grid = {top: 54, right: 24, bottom: 48, left: 70}
const seriesId = 'active-acoustic'
const horizontalZoomId = 'acoustic-horizontal'

const number = new Intl.NumberFormat('ru-RU', {
    maximumSignificantDigits: 6,
    useGrouping: false,
})

function getZoomValues({origin, step}: SpectrumSeries, start: number, end: number) {
    return {startValue: origin + start * step, endValue: origin + end * step}
}

/** Рисует акустический ряд, принимает действия мыши и управляет масштабом осей. */
export function useSpectrumChart(
    series: SpectrumSeries,
    xAxisLabel: string,
    amplitudeLabel: string,
    {
        left,
        right,
        selectingRight,
        showRight,
    }: {
        left: number
        right: number
        selectingRight: boolean
        showRight: boolean
    },
    selectPoint: (index: number) => void,
    confirmPoint: (index: number) => void,
    isSignal: boolean,
    scales: SpectrumScales | undefined,
    fill: SpectrumFill,
    harmonics: SpectrumHarmonicLine[] = [],
    relativeToHz?: number,
    requestedColor?: string,
    signalCurves?: SignalCurve[],
) {
    const appearance = useSpectrumAppearance()
    const palette = useSpectrumColors()
    const color = requestedColor ?? palette[0] ?? ''
    const container = useRef<HTMLDivElement>(null)
    const last = series.amplitudes.length - 1
    const comparison = isSignal && signalCurves !== undefined
    const fullBounds = useMemo(() => {
        const all = comparison ? [series, ...signalCurves.map((curve) => curve.series)] : [series]
        const nonempty = all.filter((item) => item.amplitudes.length > 0)
        return {
            start: Math.min(...nonempty.map((item) => item.origin)),
            end: Math.max(
                ...nonempty.map((item) => item.origin + (item.amplitudes.length - 1) * item.step),
            ),
        }
    }, [comparison, series, signalCurves])
    const firstIndex = comparison ? (fullBounds.start - series.origin) / series.step : 0
    const lastIndex = comparison ? (fullBounds.end - series.origin) / series.step : last
    const zoomEnabled = lastIndex > firstIndex
    const amplitudeZoomEnabled = isSignal || zoomEnabled
    const visible = useRef({start: firstIndex, end: lastIndex})
    const signalAxisBounds = useRef(fullBounds)
    const signalViewport = useSignalViewport(isSignal, series.axisUnit, fullBounds, scales)
    const reportSignalZoom = signalViewport.setZoomed
    const extraSeries = useMemo<LineSeriesOption[]>(
        () =>
            comparison
                ? signalCurves.map((curve) => ({
                      id: `signal-${curve.key}`,
                      type: 'line',
                      silent: true,
                      showSymbol: curve.series.amplitudes.length === 1,
                      lineStyle: {color: curve.color, width: 1.5},
                      data: getSpectrumPoints(curve.series),
                  }))
                : [],
        [comparison, signalCurves],
    )
    const points = useMemo(() => getSpectrumPoints(series), [series])
    const scaleSeries = useMemo<LineSeriesOption[]>(() => {
        if (isSignal) return []
        const {min, max} = getSpectrumAmplitudeBounds(points)
        if (min > max) return []
        // Скрытый ряд оставляет автоматический масштаб Y прежним при прореживании и зуме X.
        return [
            {
                id: 'acoustic-amplitude-bounds',
                type: 'line',
                silent: true,
                showSymbol: false,
                lineStyle: {opacity: 0},
                data: [
                    [series.origin, min],
                    [series.origin, max],
                ],
            },
        ]
    }, [isSignal, points, series.origin])
    const renderedStep = useRef(1)
    const [viewport, setViewportForReadout] = useState({start: firstIndex, end: lastIndex})
    const drawMarkers = useRef<ReturnType<typeof createSpectrumChartMarkers> | undefined>(undefined)
    const drawHarmonics = useRef<ReturnType<typeof createSpectrumHarmonicsRenderer> | undefined>(
        undefined,
    )
    const amplitudeFactor = scales?.amplitudeFactor ?? 1
    const frequencyZoom = scales?.frequencyZoom
    const {applyAmplitudeFactor, clearAmplitudeBase} = useSpectrumAmplitudeZoom(grid)
    const appliedFill = useRef<SpectrumFill | undefined>(undefined)
    const fillStyle = useEffectEvent((element: HTMLElement): LineSeriesOption['areaStyle'] => {
        appliedFill.current = fill
        return {
            color: fill === 'Заливка фоном' ? getSpectrumFillColor(element, appearance) : color,
            origin: 0,
            opacity: !isSignal && fill !== 'Без заливки' ? 1 : 0,
        }
    })

    function drawVisibleMarkers() {
        drawHarmonics.current?.(harmonics, grid, relativeToHz, appearance?.harmonicsColor)
        drawMarkers.current?.(
            isCoordinateVisible(left) ? left : undefined,
            showRight && isCoordinateVisible(right) ? right : undefined,
            selectingRight,
        )
    }

    const updateMarkers = useEffectEvent(drawVisibleMarkers)
    const updateSamples = useEffectEvent(updateDrawnSamples)
    const getCursorRange = useEffectEvent(cursorRange)
    const getMarkerRange = useEffectEvent(markerRange)
    const pickPoint = useEffectEvent((index: number) => selectPoint(index))
    const confirm = useEffectEvent((index: number) => confirmPoint(index))
    const setViewport = useEffectEvent((start: number, end: number) => changeViewport(start, end))
    const zoomByMouse = useEffectEvent((zoomIn: boolean) => scales?.zoomAmplitude(zoomIn))
    const applyAmplitudeZoom = useEffectEvent((chart: ReturnType<typeof init>) => {
        if (applyAmplitudeFactor(chart, amplitudeFactor)) {
            drawVisibleMarkers()
        }
    })
    const restoreAmplitude = useEffectEvent((chart: ReturnType<typeof init>) => {
        clearAmplitudeBase()
        applyAmplitudeZoom(chart)
    })

    const getInitialSignalViewport = useEffectEvent(() => {
        const requested = signalViewport.restore()
        return requested
            ? {
                  start: (requested.start - series.origin) / series.step,
                  end: (requested.end - series.origin) / series.step,
              }
            : {start: firstIndex, end: lastIndex}
    })

    const applyFrequencyZoom = useEffectEvent(() => {
        if (isSignal) {
            if (frequencyZoom?.mode === 'detail') {
                const {start, end} = frequencyZoom.range
                changeViewport(
                    (start - series.origin) / series.step,
                    (end - series.origin) / series.step,
                    false,
                )
            } else if (frequencyZoom?.mode === 'full' && hasHorizontalZoom()) {
                resetFrequencyZoom()
            }
            return
        }
        const savedViewport = scales?.getUpperViewport()
        if (frequencyZoom?.mode === 'full' && !savedViewport) resetFrequencyZoom()
        const requestedRange =
            savedViewport ?? (frequencyZoom?.mode === 'detail' ? frequencyZoom.range : undefined)
        if (requestedRange) {
            const range = getSpectrumDetailIndices(requestedRange, series.origin, series.step, last)
            if (range) changeViewport(range.start, range.end, false)
        }
    })

    useEffect(() => {
        const element = container.current
        if (!element) return
        let chart: ReturnType<typeof init> | undefined
        if (isSignal) {
            visible.current = getInitialSignalViewport()
            reportSignalZoom(
                visible.current.start !== firstIndex || visible.current.end !== lastIndex,
            )
        }

        const pointAt = (x: number, y: number) => {
            if (!chart?.containPixel({gridIndex: 0}, [x, y])) return
            const clicked = chart.convertFromPixel({xAxisIndex: 0}, x)
            if (typeof clicked !== 'number' || !Number.isFinite(clicked)) return
            const fractionalIndex = (clicked - series.origin) / series.step
            const {minimum, maximum, fractional} = getMarkerRange()
            const index = fractional ? fractionalIndex : Math.round(fractionalIndex)
            return Math.max(minimum, Math.min(maximum, index))
        }

        const stopPan = amplitudeZoomEnabled
            ? listenForSpectrumPan(
                  element,
                  (event) => {
                      const rect = element.getBoundingClientRect()
                      const x = event.clientX - rect.left
                      const y = event.clientY - rect.top
                      if (!chart?.containPixel({gridIndex: 0}, [x, y])) return
                      if (hasSpectrumAmplitudeZoomModifier(event)) return () => undefined
                      const width = element.clientWidth - grid.left - grid.right
                      if (
                          event.button !== 0 ||
                          width <= 0 ||
                          (isSignal &&
                              (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey))
                      )
                          return
                      return (deltaX) => {
                          if (deltaX === 0) return
                          const {start, end} = visible.current
                          const span = end - start
                          if (span <= 0 || span >= lastIndex - firstIndex) return
                          const values = getZoomValues(series, start, end)
                          const leftPixel = chart?.convertToPixel(
                              {xAxisIndex: 0},
                              values.startValue,
                          )
                          const rightPixel = chart?.convertToPixel({xAxisIndex: 0}, values.endValue)
                          const plotWidth =
                              isSignal &&
                              typeof leftPixel === 'number' &&
                              typeof rightPixel === 'number'
                                  ? rightPixel - leftPixel
                                  : width
                          if (!Number.isFinite(plotWidth) || plotWidth <= 0) return
                          const nextStart = Math.max(
                              firstIndex,
                              Math.min(lastIndex - span, start - (deltaX / plotWidth) * span),
                          )
                          setViewport(nextStart, nextStart + span)
                      }
                  },
                  (event) => {
                      const rect = element.getBoundingClientRect()
                      const index = pointAt(event.clientX - rect.left, event.clientY - rect.top)
                      if (index === undefined) return
                      event.preventDefault()
                      element.focus()
                      confirm(index)
                  },
              )
            : undefined

        const stopAmplitudeZoom = amplitudeZoomEnabled
            ? listenForSpectrumAmplitudeZoom(
                  element,
                  (x, y) => chart?.containPixel({gridIndex: 0}, [x, y]) ?? false,
                  zoomByMouse,
              )
            : undefined

        const zoomByWheel = (event: WheelEvent) => {
            if (!chart || event.deltaY === 0) return
            const rect = element.getBoundingClientRect()
            const x = event.clientX - rect.left
            const y = event.clientY - rect.top
            if (!chart.containPixel({gridIndex: 0}, [x, y])) return
            const coordinate = chart.convertFromPixel({xAxisIndex: 0}, x)
            if (typeof coordinate !== 'number' || !Number.isFinite(coordinate)) return
            event.preventDefault()
            const {start, end} = visible.current
            const span = end - start
            const available = lastIndex - firstIndex
            if (isSignal && event.deltaY > 0 && span >= available) return
            const nextSpan = Math.min(
                available,
                Math.max(Math.min(1, span), span * (event.deltaY < 0 ? 0.5 : 2)),
            )
            if (span === nextSpan) return
            const anchor = Math.max(
                start,
                Math.min(end, (coordinate - series.origin) / series.step),
            )
            const nextStart = Math.max(
                firstIndex,
                Math.min(lastIndex - nextSpan, anchor - ((anchor - start) / span) * nextSpan),
            )
            setViewport(nextStart, nextStart + nextSpan)
        }

        const handleClick = ({
            offsetX,
            offsetY,
            event,
        }: {
            offsetX: number
            offsetY: number
            event?: MouseEvent | TouchEvent
        }) => {
            if (
                event &&
                (event.ctrlKey ||
                    event.altKey ||
                    event.metaKey ||
                    event.shiftKey ||
                    ('button' in event && event.button !== 0))
            )
                return
            const index = pointAt(offsetX, offsetY)
            if (index === undefined) return
            pickPoint(index)
            element.focus()
        }

        const resize = () => {
            if (!element.clientWidth || !element.clientHeight) return
            if (chart) {
                chart.resize()
                updateSamples(chart)
                updateMarkers()
                return
            }
            const instance = init(element)
            chart = instance
            const {start, end} = visible.current
            const values = getZoomValues(series, start, end)
            const zoomValues = start !== firstIndex || end !== lastIndex ? values : undefined
            if (isSignal) {
                signalAxisBounds.current = {
                    start: Math.min(fullBounds.start, values.startValue),
                    end: Math.max(fullBounds.end, values.endValue),
                }
            }
            const step = isSignal ? 1 : getCursorRange().step
            renderedStep.current = step
            instance.getZr().on('click', handleClick)
            const {text: axisText, grid: axisStyle} = getAcousticAxisStyle(
                element,
                true,
                appearance,
            )
            const axisLabel = {...axisText, formatter: (value: number) => number.format(value)}
            chart.setOption({
                animation: false,
                backgroundColor: appearance?.spectrumBackground,
                // По бокам сетка учитывает подписи, а сверху и снизу сохраняет границы Y.
                grid: amplitudeZoomEnabled
                    ? {...grid, outerBounds: {left: 0, right: 0, top: '-100%', bottom: '-100%'}}
                    : grid,
                dataZoom:
                    zoomEnabled || isSignal
                        ? [
                              {
                                  id: horizontalZoomId,
                                  type: 'inside',
                                  // Для спектра колесо и перетаскивание используют общий видимый диапазон.
                                  disabled: !isSignal,
                                  xAxisIndex: 0,
                                  filterMode: 'none',
                                  zoomOnMouseWheel: false,
                                  moveOnMouseMove: false,
                                  moveOnMouseWheel: false,
                                  ...zoomValues,
                              },
                          ]
                        : undefined,
                xAxis: {
                    type: 'value',
                    name: xAxisLabel,
                    nameLocation: 'end',
                    nameGap: 0,
                    nameTextStyle: {
                        ...axisText,
                        align: 'right',
                        verticalAlign: 'top',
                        padding: [26, 0, 0, 0],
                    },
                    min: isSignal ? signalAxisBounds.current.start : series.origin,
                    max:
                        isSignal && signalAxisBounds.current.end > signalAxisBounds.current.start
                            ? signalAxisBounds.current.end
                            : zoomEnabled
                              ? fullBounds.end
                              : undefined,
                    minInterval: series.axisUnit === 'sample' ? 1 : undefined,
                    ...axisStyle,
                    axisLabel,
                },
                yAxis: {
                    type: 'value',
                    name: amplitudeLabel,
                    nameLocation: 'end',
                    nameRotate: 0,
                    nameGap: 10,
                    nameTextStyle: {...axisText, align: 'right'},
                    ...axisStyle,
                    axisLabel,
                    min: undefined,
                    max: undefined,
                },
                series: [
                    {
                        id: seriesId,
                        type: 'line',
                        // Клик обрабатывает поле графика. Наведение не должно выделять кривую.
                        silent: true,
                        showSymbol: series.amplitudes.length === 1,
                        lineStyle: {color, width: 1.5},
                        areaStyle: fillStyle(element),
                        data: sampleSpectrumPoints(points, step),
                    },
                    ...extraSeries,
                    ...(step > 1 ? scaleSeries : []),
                ],
            })
            drawHarmonics.current = createSpectrumHarmonicsRenderer(instance)
            drawMarkers.current = createSpectrumChartMarkers(
                instance,
                series,
                grid,
                color,
                isSignal,
            )
            if (zoomEnabled || isSignal) instance.on('datazoom', () => updateMarkers())
            restoreAmplitude(instance)
            updateMarkers()
        }

        const stopResize = observeSpectrumChartSize(element, resize)
        if (zoomEnabled)
            element.addEventListener('wheel', zoomByWheel, {passive: false, capture: true})
        resize()
        return () => {
            stopResize()
            stopPan?.()
            if (zoomEnabled) element.removeEventListener('wheel', zoomByWheel, true)
            stopAmplitudeZoom?.()
            chart?.getZr().off('click', handleClick)
            chart?.dispose()
            drawMarkers.current = undefined
            drawHarmonics.current = undefined
            appliedFill.current = undefined
        }
    }, [
        series,
        points,
        scaleSeries,
        xAxisLabel,
        amplitudeLabel,
        zoomEnabled,
        amplitudeZoomEnabled,
        last,
        isSignal,
        color,
        comparison,
        extraSeries,
        firstIndex,
        lastIndex,
        fullBounds,
        reportSignalZoom,
        appearance,
    ])

    useEffect(() => {
        if (appliedFill.current === undefined || appliedFill.current === fill) return
        const element = container.current
        const chart = element && getInstanceByDom(element)
        if (element && chart) {
            chart.setOption({series: [{id: seriesId, areaStyle: fillStyle(element)}]})
        }
    }, [fill])

    useEffect(() => {
        updateMarkers()
    }, [left, right, selectingRight, showRight, harmonics, relativeToHz])

    useEffect(() => applyFrequencyZoom(), [frequencyZoom])

    useEffect(() => {
        const element = container.current
        const chart = element && getInstanceByDom(element)
        if (chart) applyAmplitudeZoom(chart)
    }, [amplitudeFactor])

    function changeViewport(start: number, end: number, persist = true) {
        const element = container.current
        if (!element || (visible.current.start === start && visible.current.end === end)) return
        visible.current = {start, end}
        const values = getZoomValues(series, start, end)
        if (isSignal) {
            setSignalAxisBounds(values.startValue, values.endValue)
            reportSignalZoom(hasHorizontalZoom())
        }
        if (persist) {
            const range = {start: values.startValue, end: values.endValue}
            if (isSignal) signalViewport.save(range)
            else scales?.setUpperViewport(range)
        }
        if (!isSignal) setViewportForReadout(visible.current)
        const chart = getInstanceByDom(element)
        if (chart) updateDrawnSamples(chart)
        chart?.dispatchAction({
            type: 'dataZoom',
            dataZoomId: horizontalZoomId,
            ...values,
        })
    }

    function resetFrequencyZoom() {
        const element = container.current
        if (!element || (!zoomEnabled && !isSignal)) return
        if (isSignal) {
            signalViewport.clear()
            setSignalAxisBounds(fullBounds.start, fullBounds.end)
        } else {
            scales?.setUpperViewport(undefined)
        }
        visible.current = {start: firstIndex, end: lastIndex}
        if (!isSignal) setViewportForReadout(visible.current)
        const chart = getInstanceByDom(element)
        if (chart) updateDrawnSamples(chart)
        chart?.dispatchAction({
            type: 'dataZoom',
            dataZoomId: horizontalZoomId,
            start: 0,
            end: 100,
        })
    }

    function setSignalAxisBounds(start: number, end: number) {
        const element = container.current
        const chart = element && getInstanceByDom(element)
        const min = Math.min(start, fullBounds.start)
        const max = Math.max(end, fullBounds.end)
        const previous = signalAxisBounds.current
        if (previous?.start === min && previous.end === max) return
        signalAxisBounds.current = {start: min, end: max}
        chart?.setOption({xAxis: {min, max: max > min ? max : undefined}})
    }

    function panPage(direction: -1 | 1) {
        const range = panSpectrumRange(
            visible.current,
            {start: firstIndex, end: lastIndex},
            direction,
        )
        if (!range) return false
        changeViewport(range.start, range.end)
        return true
    }

    function updateDrawnSamples(chart: ReturnType<typeof init>) {
        if (isSignal) return
        const {step} = cursorRange()
        if (step === renderedStep.current) return
        renderedStep.current = step
        chart.setOption({
            series: [
                {id: seriesId, data: sampleSpectrumPoints(points, step)},
                ...(step > 1 ? scaleSeries : []),
            ],
        })
    }

    function hasHorizontalZoom() {
        const {start, end} = visible.current
        return isSignal
            ? start !== firstIndex || end !== lastIndex
            : start > firstIndex || end < lastIndex
    }

    function markerRange() {
        const visibleRange = getVisiblePointRange(visible.current)
        const fractional =
            (comparison && series.axisUnit !== 'sample') ||
            (isSignal && visibleRange.minimum > visibleRange.maximum)
        const minimum = fractional ? visible.current.start : visibleRange.minimum
        const maximum = fractional ? visible.current.end : visibleRange.maximum
        return {minimum, maximum, fractional}
    }

    function cursorRange() {
        const {minimum, maximum} = markerRange()
        const width = (container.current?.clientWidth ?? 0) - grid.left - grid.right
        return {
            minimum,
            maximum,
            step: getSpectrumPointStep(maximum - minimum + 1, width),
        }
    }

    function isCoordinateVisible(coordinate: number) {
        const {startValue, endValue} = getZoomValues(
            series,
            visible.current.start,
            visible.current.end,
        )
        return isSpectrumCoordinateInRange(coordinate, startValue, endValue)
    }

    return {
        container,
        resetFrequencyZoom,
        panPage,
        cursorRange,
        isCoordinateVisible,
        viewport,
        hasHorizontalZoom,
        zoomEnabled,
        firstIndex,
        lastIndex,
    }
}
