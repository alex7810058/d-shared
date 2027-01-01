import {CustomChart} from 'echarts/charts'
import {GridComponent} from 'echarts/components'
import {init, use} from 'echarts/core'
import {CanvasRenderer} from 'echarts/renderers'
import {useEffect, useEffectEvent, useMemo, useRef} from 'react'

import type {SpectrumFrequencyRange} from '../model/spectra'
import {
    type SpectrumOverviewCurve,
    type SpectrumOverviewDisplay,
    type SpectrumOverviewMarkers,
} from '../model/spectrum-display'
import type {SpectrumHarmonicLine} from '../model/spectrum-display'
import {getAcousticAxisStyle, getSpectrumFillColor} from '../utils/acoustic-axis-style'
import {getSpectrumDepthFrame, getSpectrumDepthSeries} from '../utils/spectrum-overview-display'
import {
    getSpectrumOverviewLayout,
    orderSpectrumOverviewCurves,
    spectrumOverviewGrid,
} from '../utils/spectrum-overview-layout'
import {
    hasSpectrumAmplitudeZoomModifier,
    listenForSpectrumAmplitudeZoom,
} from './spectrum-amplitude-gestures'
import {listenForSpectrumPan} from './spectrum-chart-pan'
import {observeSpectrumChartSize} from './spectrum-chart-resize'
import {createSpectrumHarmonicsRenderer} from './spectrum-harmonics'
import {createSpectrumOverviewMarkers} from './spectrum-overview-markers'
import {useSpectrumAmplitudeZoom} from './useSpectrumAmplitudeZoom'
import {useSpectrumAppearance} from './useSpectrumAppearance'

use([CustomChart, GridComponent, CanvasRenderer])

const axisNumber = new Intl.NumberFormat('ru-RU', {maximumSignificantDigits: 6, useGrouping: false})

/** Отрисовывает общий график и переводит щелчок в частоту его собственного маркера. */
export function useSpectrumOverviewChart(
    curves: SpectrumOverviewCurve[],
    amplitudeLabel: string,
    {left, right, selectingRight}: SpectrumOverviewMarkers,
    setMarker: (value: number) => void,
    confirmMarker: (value: number) => void,
    viewport: SpectrumFrequencyRange | undefined,
    amplitudeFactor: number,
    canZoomAmplitude: boolean,
    zoomAmplitude: (zoomIn: boolean) => void,
    {view, fill, activeKey, spacing}: SpectrumOverviewDisplay,
    relativeFrequency = false,
    harmonics: SpectrumHarmonicLine[] = [],
    relativeToHz?: number,
) {
    const appearance = useSpectrumAppearance()
    const container = useRef<HTMLDivElement>(null)
    const chart = useRef<ReturnType<typeof init> | undefined>(undefined)
    const renderedLayout = useRef({grid: spectrumOverviewGrid, xStep: 0, yStep: 0})
    const drawMarkers = useRef<ReturnType<typeof createSpectrumOverviewMarkers> | undefined>(
        undefined,
    )
    const drawHarmonics = useRef<ReturnType<typeof createSpectrumHarmonicsRenderer> | undefined>(
        undefined,
    )
    const ordered = useMemo(
        () => orderSpectrumOverviewCurves(curves, activeKey),
        [curves, activeKey],
    )
    const {applyAmplitudeFactor, clearAmplitudeBase} = useSpectrumAmplitudeZoom({
        get top() {
            return renderedLayout.current.grid.top
        },
        get bottom() {
            return renderedLayout.current.grid.bottom
        },
    })
    const getLayout = () =>
        getSpectrumOverviewLayout(
            view,
            spacing,
            ordered.length,
            container.current?.clientWidth ?? 0,
            container.current?.clientHeight ?? 0,
        )
    const getFrequencyBounds = () => ({
        min: viewport?.start ?? ('dataMin' as const),
        max: viewport?.end ?? ('dataMax' as const),
    })
    const updateMarkers = useEffectEvent(() => {
        drawMarkers.current?.(ordered, renderedLayout.current, {left, right, selectingRight})
        drawHarmonics.current?.(
            ordered.length === 1 && ordered[0]?.key === activeKey ? harmonics : [],
            renderedLayout.current.grid,
            relativeToHz,
            appearance?.harmonicsColor,
        )
    })
    const plot = useEffectEvent((instance: ReturnType<typeof init>) => {
        const layout = getLayout()
        renderedLayout.current = layout
        const element = container.current
        const {grid: axisStyle, text: axisText} = getAcousticAxisStyle(
            element,
            layout.xStep === 0,
            appearance,
        )
        const background =
            fill === 'Заливка фоном' && element ? getSpectrumFillColor(element, appearance) : '#fff'
        const series = [
            ...getSpectrumDepthFrame(layout, ordered.length),
            ...getSpectrumDepthSeries(ordered, layout, fill, background),
        ]

        instance.setOption(
            {
                animation: false,
                backgroundColor: appearance?.spectrumBackground,
                grid: {
                    ...layout.grid,
                    outerBounds: {left: 0, right: 0, top: '-100%', bottom: '-100%'},
                },
                xAxis: {
                    type: 'value',
                    name: relativeFrequency ? 'Частота, F₀' : 'Частота, Гц',
                    nameLocation: 'middle',
                    nameGap: 27,
                    ...getFrequencyBounds(),
                    ...axisStyle,
                    nameTextStyle: axisText,
                    axisLabel: {
                        ...axisText,
                        formatter: (value: number) => axisNumber.format(value),
                    },
                },
                yAxis: {
                    type: 'value',
                    name: amplitudeLabel,
                    nameLocation: 'middle',
                    nameRotate: 90,
                    nameGap: 50,
                    ...axisStyle,
                    nameTextStyle: axisText,
                    axisLabel: {
                        ...axisText,
                        formatter: (value: number) => axisNumber.format(value),
                    },
                },
                series,
            },
            {notMerge: true},
        )
        clearAmplitudeBase()
        applyAmplitudeFactor(instance, amplitudeFactor)
        updateMarkers()
    })
    const replotAfterResize = useEffectEvent((instance: ReturnType<typeof init>) => {
        const {grid} = getLayout()
        const previous = renderedLayout.current.grid
        if (
            grid.top !== previous.top ||
            grid.right !== previous.right ||
            grid.bottom !== previous.bottom ||
            grid.left !== previous.left
        )
            plot(instance)
        else updateMarkers()
    })
    const updateFrequencyZoom = useEffectEvent(() => {
        chart.current?.setOption({xAxis: getFrequencyBounds()})
        updateMarkers()
    })
    const updateAmplitudeZoom = useEffectEvent(() => {
        if (chart.current && applyAmplitudeFactor(chart.current, amplitudeFactor)) updateMarkers()
    })
    const selectMarker = useEffectEvent(setMarker)
    const confirm = useEffectEvent(confirmMarker)
    const zoomByMouse = useEffectEvent(zoomAmplitude)
    const canZoomByMouse = useEffectEvent(() => canZoomAmplitude)

    useEffect(() => {
        const element = container.current
        if (!element) return

        type PlotClick = {offsetX: number; offsetY: number; event?: MouseEvent | TouchEvent}
        function takeInput({offsetX, offsetY, event}: PlotClick, onFrequency: (x: number) => void) {
            if (
                event &&
                (event.ctrlKey ||
                    event.altKey ||
                    event.metaKey ||
                    event.shiftKey ||
                    ('button' in event && event.button !== 0))
            )
                return
            const instance = chart.current
            if (!instance?.containPixel({gridIndex: 0}, [offsetX, offsetY])) return
            const value = instance.convertFromPixel({xAxisIndex: 0}, offsetX)
            if (typeof value === 'number' && Number.isFinite(value)) {
                onFrequency(value)
                element?.focus()
            }
        }
        const onClick = (event: PlotClick) => takeInput(event, selectMarker)
        const onDoubleClick = (event: PlotClick) => takeInput(event, confirm)
        const containsPoint = (x: number, y: number) =>
            canZoomByMouse() && (chart.current?.containPixel({gridIndex: 0}, [x, y]) ?? false)
        // Ctrl с перетаскиванием не считается щелчком для масштаба Y.
        const stopControlDrag = listenForSpectrumPan(element, (event) => {
            if (!hasSpectrumAmplitudeZoomModifier(event)) return
            const rect = element.getBoundingClientRect()
            if (containsPoint(event.clientX - rect.left, event.clientY - rect.top))
                return () => undefined
        })
        const stopAmplitudeZoom = listenForSpectrumAmplitudeZoom(
            element,
            containsPoint,
            zoomByMouse,
        )

        const ready = () => element.clientWidth > 0 && element.clientHeight > 0
        function initialize() {
            const instance = init(element)
            chart.current = instance
            drawMarkers.current = createSpectrumOverviewMarkers(instance)
            drawHarmonics.current = createSpectrumHarmonicsRenderer(instance)
            instance.getZr().on('dblclick', onDoubleClick)
            instance.getZr().on('click', onClick)
            return instance
        }
        const stopResize = observeSpectrumChartSize(element, () => {
            if (!ready()) return
            if (chart.current) {
                chart.current.resize()
                replotAfterResize(chart.current)
            } else plot(initialize())
        })
        if (ready()) initialize()

        return () => {
            stopResize()
            stopControlDrag()
            stopAmplitudeZoom()
            chart.current?.getZr().off('click', onClick)
            chart.current?.getZr().off('dblclick', onDoubleClick)
            chart.current?.dispose()
            chart.current = undefined
            drawMarkers.current = undefined
            drawHarmonics.current = undefined
        }
    }, [])

    useEffect(() => {
        if (chart.current) plot(chart.current)
    }, [ordered, amplitudeLabel, view, fill, spacing, relativeFrequency, appearance])

    useEffect(() => updateMarkers(), [left, right, selectingRight, harmonics, relativeToHz])
    useEffect(() => updateFrequencyZoom(), [viewport?.start, viewport?.end])
    useEffect(() => updateAmplitudeZoom(), [amplitudeFactor])

    return container
}
