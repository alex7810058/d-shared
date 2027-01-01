import type {KeyboardEvent} from 'react'

import {moveChartCursor} from '@/shared/lib/chart-cursor'

import {useSpectrumLabelStyles} from '../../hooks/useSpectrumAppearance'
import {useSpectrumChart} from '../../hooks/useSpectrumChart'
import {useSpectrumMarkers, type SpectrumMarkers} from '../../hooks/useSpectrumMarkers'
import {useSpectrumReset} from '../../hooks/useSpectrumReset'
import {useSpectrumScales, type SpectrumScales} from '../../hooks/useSpectrumScales'
import type {
    SignalCurve,
    SignalGroupShortcuts,
    SpectrumSeries,
    SpectrumStatisticsInput,
} from '../../model/spectra'
import type {SpectrumHarmonicLine} from '../../model/spectrum-display'
import {spectrumSpacingShortcuts, type SpectrumFill} from '../../model/spectrum-display'
import {formatSpectrumNumber} from '../../utils/spectrum-number'
import {isSpectrumCoordinateInRange} from '../../utils/utils'
import {SpectrumMarkerReadout} from './SpectrumMarkerReadout'
import {SpectrumStatistics} from './SpectrumStatistics'

export const chartAxes = {
    Hz: {label: 'Частота, Гц', marker: 'Частота', suffix: ' Гц'},
    ms: {label: 'Время, мс', marker: 'Время', suffix: ' мс'},
    sample: {label: 'Номер отсчёта', marker: 'Номер отсчёта', suffix: ''},
}

const cursorKeys = 'ArrowLeft ArrowRight Home End Control+ArrowLeft Control+ArrowRight'

export function SpectrumChart({
    fill = 'Без заливки',
    color,
    onSpacingKeyDown,
    series,
    statistics,
    signalCurves,
    signalGroupShortcuts,
    recordName,
    amplitudeLabel,
    unit,
    isSignal,
    fillPanel,
    linkedMarkers,
    scales: linkedScales,
    unitsShortcut,
    relativeFrequency = false,
    relativeAvailable,
    harmonics = [],
    relativeToHz,
}: {
    fill?: SpectrumFill
    color?: string
    onSpacingKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void
    series: SpectrumSeries
    statistics?: SpectrumStatisticsInput
    signalCurves?: SignalCurve[]
    signalGroupShortcuts?: SignalGroupShortcuts
    recordName: string
    amplitudeLabel: string
    unit?: string
    isSignal: boolean
    fillPanel: boolean
    linkedMarkers?: SpectrumMarkers
    scales?: SpectrumScales
    unitsShortcut?: boolean
    relativeFrequency?: boolean
    relativeAvailable?: boolean
    harmonics?: SpectrumHarmonicLine[]
    relativeToHz?: number
}) {
    const localScales = useSpectrumScales()
    const signalStyle = useSpectrumLabelStyles()?.active
    const scales = linkedScales ?? (isSignal ? localScales : undefined)
    const last = series.amplitudes.length - 1
    const axis = relativeFrequency
        ? {label: 'Частота, F₀', marker: 'Частота', suffix: ' F₀'}
        : chartAxes[series.axisUnit]
    const detailed = scales?.frequencyZoom?.mode === 'detail'
    const coordinateAt = (index: number) => series.origin + index * series.step
    const localMarkers = useSpectrumMarkers(0)
    const signalMarkers = useSpectrumMarkers(series.origin)
    const comparison = isSignal && signalCurves !== undefined
    const markers =
        linkedMarkers ??
        (isSignal
            ? signalMarkers
            : {
                  ...localMarkers,
                  left: coordinateAt(Math.min(last, localMarkers.left)),
                  right: coordinateAt(Math.min(last, localMarkers.right)),
                  active: coordinateAt(Math.min(last, localMarkers.active)),
              })
    function indexAt(coordinate: number) {
        const fractional = (coordinate - series.origin) / series.step
        const nearest = Math.round(fractional)
        const sample = coordinateAt(nearest)
        return isSpectrumCoordinateInRange(coordinate, sample, sample) ? nearest : fractional
    }
    const activeIndex = Math.round(indexAt(markers.active))
    const {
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
    } = useSpectrumChart(
        series,
        axis.label,
        unit ?? amplitudeLabel,
        markers,
        selectPoint,
        confirmPoint,
        isSignal,
        scales,
        fill,
        harmonics,
        relativeToHz,
        color,
        signalCurves,
    )

    const supportsInterval = zoomEnabled
    const signalPanelKeys = [
        signalGroupShortcuts?.switchChart && 'F6 Shift+F6',
        signalGroupShortcuts?.selectCurve && 'Control+ArrowUp Control+ArrowDown',
        signalGroupShortcuts && 'Alt+K',
    ]
        .filter(Boolean)
        .join(' ')
    const spectrumKeys = supportsInterval
        ? `ArrowUp ArrowDown Enter Escape${linkedMarkers ? ' Control+ArrowUp Control+ArrowDown F6 Shift+F6 Alt+K' : ''}${unitsShortcut ? ' F3' : ''}`
        : scales || markers.showRight || detailed
          ? 'Escape'
          : ''
    const chartKeys = isSignal
        ? ['ArrowUp ArrowDown', supportsInterval ? 'Enter Escape' : 'Escape', signalPanelKeys]
              .filter(Boolean)
              .join(' ')
        : spectrumKeys
    const shortcuts = [
        cursorKeys,
        chartKeys,
        zoomEnabled && 'PageUp PageDown',
        onSpacingKeyDown && spectrumSpacingShortcuts.trim(),
        relativeAvailable && 'F7',
        !isSignal && 'F2 Alt+J Alt+V Alt+Y',
    ]
        .filter(Boolean)
        .join(' ')

    function selectPoint(index: number) {
        if (!linkedMarkers) {
            if (isSignal) signalMarkers.select(coordinateAt(index))
            else localMarkers.select(index)
            return
        }
        const coordinate = linkedMarkers.limit(coordinateAt(index))
        if (isCoordinateVisible(coordinate)) linkedMarkers.select(coordinate)
    }

    function confirmPoint(index?: number) {
        if (!supportsInterval) return
        const coordinate = markers.limit(index === undefined ? markers.active : coordinateAt(index))
        if (!isCoordinateVisible(coordinate)) return
        if (
            !markers.selectingRight &&
            ((!isSignal &&
                isSpectrumCoordinateInRange(
                    coordinate,
                    coordinateAt(viewport.end),
                    coordinateAt(viewport.end),
                )) ||
                (isSignal &&
                    !signalGroupShortcuts &&
                    !comparison &&
                    isSpectrumCoordinateInRange(
                        coordinate,
                        coordinateAt(last),
                        coordinateAt(last),
                    )))
        ) {
            markers.select(coordinate)
            return
        }
        const range = markers.confirm(coordinate)
        if (range) scales?.showDetail(range)
    }

    const {escape} = useSpectrumReset(markers, scales, hasHorizontalZoom, resetFrequencyZoom)

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        onSpacingKeyDown?.(event)
        if (event.altKey || event.metaKey || event.shiftKey) return
        if (!event.ctrlKey && (event.key === 'PageUp' || event.key === 'PageDown')) {
            if (panPage(event.key === 'PageUp' ? -1 : 1)) event.preventDefault()
            return
        }
        const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
        if (event.ctrlKey && !horizontal) return
        if (
            (supportsInterval || isSignal) &&
            (event.key === 'ArrowUp' || event.key === 'ArrowDown')
        ) {
            if (event.currentTarget.ownerDocument.activeElement !== event.currentTarget) return
            event.preventDefault()
            scales?.zoomAmplitude(event.key === 'ArrowUp')
            return
        }
        if (supportsInterval && event.key === 'Enter' && !event.repeat) {
            event.preventDefault()
            confirmPoint()
            return
        }
        if (event.key === 'Escape' && escape(event.repeat)) {
            event.preventDefault()
            return
        }
        const key = {ArrowUp: 'ArrowRight', ArrowDown: 'ArrowLeft'}[event.key] ?? event.key
        const range = cursorRange()
        if (range.minimum > range.maximum) return
        const step = range.step * (event.ctrlKey ? 10 : 1)
        if (
            horizontal &&
            scales &&
            markers.moveZone(
                key,
                step,
                series,
                {start: coordinateAt(firstIndex), end: coordinateAt(lastIndex)},
                scales,
            )
        ) {
            event.preventDefault()
            return
        }
        const position = indexAt(markers.active)
        const startingIndex = key === 'ArrowRight' ? Math.floor(position) : Math.ceil(position)
        const next = moveChartCursor(key, startingIndex, range.minimum, range.maximum, step)
        if (next !== undefined) {
            selectPoint(next)
            event.preventDefault()
        }
    }

    function pointText(coordinate: number) {
        const x = `${formatSpectrumNumber(coordinate)}${axis.suffix}`
        const position = indexAt(coordinate)
        if (
            !isSignal &&
            !isSpectrumCoordinateInRange(
                coordinate,
                coordinateAt(viewport.start),
                coordinateAt(viewport.end),
            )
        ) {
            return {x, detail: 'Вне диапазона'}
        }
        const endCoordinate = coordinateAt(last)
        if (isSignal && !isSpectrumCoordinateInRange(coordinate, series.origin, endCoordinate)) {
            return {x, y: '—', detail: 'Вне диапазона сигнала'}
        }
        const index = Math.round(position)
        const amplitude = series.amplitudes[index]
        const sample = coordinateAt(index)
        return {
            x,
            y:
                typeof amplitude === 'number' && Number.isFinite(amplitude)
                    ? `${formatSpectrumNumber(amplitude)}${unit ? ` ${unit}` : ''}`
                    : '—',
            detail: isSpectrumCoordinateInRange(coordinate, sample, sample)
                ? undefined
                : `отсчёт ${formatSpectrumNumber(sample)}${axis.suffix}`,
        }
    }

    const leftPoint = pointText(markers.left)
    const rightPoint = pointText(markers.right)
    const activePoint = markers.selectingRight ? rightPoint : leftPoint
    const coordinateText = `${axis.marker} ${activePoint.x}`
    const amplitudeText = activePoint.y === undefined ? undefined : `Амплитуда ${activePoint.y}`
    const activeLabel = markers.selectingRight ? 'Правый маркер' : 'Левый маркер'
    const pointDescription = [coordinateText, amplitudeText, activePoint.detail]
        .filter(Boolean)
        .join('. ')

    return (
        <>
            <div
                ref={container}
                data-spectrum-focus={comparison ? 'overview' : 'primary'}
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Маркер управляется на полотне графика.
                role="slider"
                aria-label={`Маркер ${recordName}`}
                aria-valuemin={comparison ? firstIndex : 0}
                aria-valuemax={comparison ? lastIndex : last}
                aria-valuenow={
                    comparison
                        ? Math.max(firstIndex, Math.min(lastIndex, indexAt(markers.active)))
                        : Math.max(0, Math.min(last, activeIndex))
                }
                aria-valuetext={
                    isSignal && !markers.showRight
                        ? pointDescription
                        : `${activeLabel}. ${pointDescription}`
                }
                aria-keyshortcuts={shortcuts}
                tabIndex={0}
                onKeyDown={handleKeyDown}
                className={`focus-visible:ring-ring w-full rounded focus-visible:ring-2 focus-visible:outline-none ${fillPanel ? 'min-h-24 flex-1' : 'h-[clamp(18rem,50vh,35rem)]'}`}
            />

            <div className="flex flex-wrap gap-2 px-1 pt-1 text-sm">
                {isSignal && !markers.showRight && (
                    <output
                        aria-label="Текущая точка сигнала"
                        style={signalStyle}
                        aria-atomic="true"
                        className="flex flex-wrap items-center gap-1"
                    >
                        <span className="rounded border px-2 py-0.5">{coordinateText}</span>
                        {amplitudeText && (
                            <span className="rounded border px-2 py-0.5">{amplitudeText}</span>
                        )}
                        {activePoint.detail === 'Вне диапазона сигнала' && (
                            <span>{activePoint.detail}</span>
                        )}
                    </output>
                )}
                {(!isSignal || markers.showRight) && (
                    <>
                        <SpectrumMarkerReadout
                            label={`Левый маркер ${recordName}`}
                            side="Левый маркер"
                            point={leftPoint}
                            active={!markers.selectingRight}
                        />
                        <SpectrumMarkerReadout
                            label={`Правый маркер ${recordName}`}
                            side="Правый маркер"
                            point={rightPoint}
                            active={markers.selectingRight}
                        />
                    </>
                )}
                {statistics && (
                    <SpectrumStatistics
                        {...statistics}
                        series={series}
                        left={markers.left}
                        right={markers.showRight ? markers.right : undefined}
                        detail={
                            scales?.frequencyZoom?.mode === 'detail'
                                ? scales.frequencyZoom.range
                                : undefined
                        }
                    />
                )}
            </div>
        </>
    )
}
