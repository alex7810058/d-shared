import {useEffect, type KeyboardEvent} from 'react'

import {moveChartCursor} from '@/shared/lib/chart-cursor'

import type {SpectrumMarkers} from '../../hooks/useSpectrumMarkers'
import {useSpectrumOverviewChart} from '../../hooks/useSpectrumOverviewChart'
import {useSpectrumReset} from '../../hooks/useSpectrumReset'
import type {SpectrumScales} from '../../hooks/useSpectrumScales'
import type {SpectrumHarmonicLine} from '../../model/spectrum-display'
import {
    spectrumSpacingShortcuts,
    type SpectrumOverviewCurve,
    type SpectrumOverviewDisplay,
} from '../../model/spectrum-display'
import {formatSpectrumNumber} from '../../utils/spectrum-number'
import {getSpectrumOverviewLayout} from '../../utils/spectrum-overview-layout'
import {panSpectrumRange} from '../../utils/spectrum-pan'
import {getSpectrumPointStep} from '../../utils/spectrum-point-density'
import {getSpectrumDetailIndices, isSpectrumCoordinateInRange} from '../../utils/utils'
import {SpectrumMarkerReadout} from './SpectrumMarkerReadout'

/** Показывает общие маркеры в шкале обзора и принимает действия мыши и клавиатуры. */
export function SpectrumOverviewPlot({
    display,
    onSpacingKeyDown,
    curves,
    amplitudeLabel,
    markers,
    scales,
    unitsShortcut,
    relativeFrequency = false,
    relativeAvailable,
    harmonics = [],
    relativeToHz,
}: {
    display: SpectrumOverviewDisplay
    onSpacingKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void
    curves: SpectrumOverviewCurve[]
    amplitudeLabel: string
    markers: SpectrumMarkers
    scales: SpectrumScales
    unitsShortcut?: boolean
    relativeFrequency?: boolean
    relativeAvailable?: boolean
    harmonics?: SpectrumHarmonicLine[]
    relativeToHz?: number
}) {
    const fullStart = Math.min(...curves.map(({data}) => data[0]?.[0] ?? Infinity))
    const fullEnd = Math.max(...curves.map(({data}) => data.at(-1)?.[0] ?? -Infinity))
    const detail = scales.frequencyZoom?.mode === 'detail' ? scales.frequencyZoom.range : undefined
    const ranges = detail
        ? curves.flatMap(({data, step}) => {
              const origin = data[0]?.[0]
              if (origin === undefined) return []
              const indices = getSpectrumDetailIndices(detail, origin, step, data.length - 1)
              return indices
                  ? [{start: origin + indices.start * step, end: origin + indices.end * step}]
                  : []
          })
        : []
    const roundedViewport =
        ranges.length > 0
            ? {
                  start: Math.min(...ranges.map(({start}) => start)),
                  end: Math.max(...ranges.map(({end}) => end)),
              }
            : undefined
    const savedViewport = scales.overviewViewport
    const panBounds = {start: fullStart, end: fullEnd}
    const fittedViewport = savedViewport && panSpectrumRange(savedViewport, panBounds, 0)
    const viewport = fittedViewport ?? roundedViewport
    const {setOverviewViewport} = scales
    useEffect(() => {
        if (savedViewport && fittedViewport !== savedViewport) setOverviewViewport(fittedViewport)
    }, [savedViewport, fittedViewport, setOverviewViewport])
    const canPan = viewport !== undefined && panSpectrumRange(viewport, panBounds, 0) !== undefined
    const lower = viewport?.start ?? fullStart
    const upper = viewport?.end ?? fullEnd
    const {left, right, active, selectingRight, showRight} = markers
    const isVisible = (frequency: number) => isSpectrumCoordinateInRange(frequency, lower, upper)
    const clamp = (value: number) => Math.min(upper, Math.max(lower, value))
    const container = useSpectrumOverviewChart(
        curves,
        amplitudeLabel,
        {
            left: isVisible(left) ? left : undefined,
            right: showRight && isVisible(right) ? right : undefined,
            selectingRight,
        },
        select,
        confirm,
        viewport,
        scales.amplitudeFactor,
        fullEnd > fullStart,
        scales.zoomAmplitude,
        display,
        relativeFrequency,
        harmonics,
        relativeToHz,
    )

    function select(frequency: number) {
        const next = markers.limit(clamp(frequency))
        if (isVisible(next)) markers.select(next)
    }

    function confirm(frequency: number) {
        if (!isVisible(frequency)) return
        const next = markers.limit(clamp(frequency))
        if (upper > lower && isVisible(next) && (selectingRight || next < upper)) {
            const range = markers.confirm(next)
            if (range) scales.showDetail(range)
        }
    }

    const {escape} = useSpectrumReset(markers, scales)

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        onSpacingKeyDown?.(event)
        if (event.altKey || event.metaKey || event.shiftKey) return
        const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
        if (event.ctrlKey && !horizontal) return
        if ((event.key === 'PageUp' || event.key === 'PageDown') && viewport && canPan) {
            event.preventDefault()
            const next = panSpectrumRange(viewport, panBounds, event.key === 'PageUp' ? -1 : 1)
            if (next !== viewport) setOverviewViewport(next)
            return
        }
        if (fullEnd > fullStart && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            if (event.currentTarget.ownerDocument.activeElement !== event.currentTarget) return
            event.preventDefault()
            scales.zoomAmplitude(event.key === 'ArrowUp')
            return
        }
        if (event.key === 'Enter' && !event.repeat && upper > lower) {
            event.preventDefault()
            confirm(active)
            return
        }
        if (event.key === 'Escape' && escape(event.repeat)) {
            event.preventDefault()
            return
        }
        const curve = curves.find(({key}) => key === display.activeKey)
        const origin = curve?.data[0]?.[0]
        const range =
            curve && origin !== undefined
                ? getSpectrumDetailIndices(
                      {start: lower, end: upper},
                      origin,
                      curve.step,
                      curve.data.length - 1,
                  )
                : undefined
        const element = container.current
        const layout = getSpectrumOverviewLayout(
            display.view,
            display.spacing,
            curves.length,
            element?.clientWidth ?? 0,
            element?.clientHeight ?? 0,
        )
        const width = (element?.clientWidth ?? 0) - layout.grid.left - layout.grid.right
        const count = event.ctrlKey ? 10 : 1
        const step = getSpectrumPointStep(range ? range.end - range.start + 1 : 1, width) * count
        if (
            horizontal &&
            curve &&
            origin !== undefined &&
            markers.moveZone(event.key, step, {origin, step: curve.step}, panBounds, scales)
        ) {
            event.preventDefault()
            return
        }
        const distance = curve ? curve.step * step : ((upper - lower) / 100) * count
        const next = moveChartCursor(event.key, active, lower, upper, distance)
        if (next === undefined) return
        event.preventDefault()
        select(next)
    }

    function point(frequency: number) {
        return {
            x: `${formatSpectrumNumber(frequency)} ${relativeFrequency ? 'F₀' : 'Гц'}`,
            detail: isVisible(frequency) ? undefined : 'Вне диапазона',
        }
    }

    const activePoint = point(active)
    const activeLabel = selectingRight ? 'Правый маркер' : 'Левый маркер'
    const activeText = [activeLabel, activePoint.x, activePoint.detail].filter(Boolean).join('. ')
    return (
        <>
            <div
                ref={container}
                data-spectrum-focus="overview"
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Маркер управляется на полотне графика.
                role="slider"
                tabIndex={0}
                aria-label="Маркер выбранных спектров"
                aria-valuemin={lower}
                aria-valuemax={upper}
                aria-valuenow={clamp(active)}
                aria-valuetext={activeText}
                aria-keyshortcuts={`${
                    upper > lower
                        ? `ArrowLeft ArrowRight Control+ArrowLeft Control+ArrowRight Control+ArrowUp Control+ArrowDown ArrowUp ArrowDown Home End Enter Escape F6 Shift+F6 Alt+K${unitsShortcut ? ' F3' : ''}`
                        : 'ArrowLeft ArrowRight Home End Escape'
                }${canPan ? ' PageUp PageDown' : ''}${onSpacingKeyDown ? spectrumSpacingShortcuts : ''}${relativeAvailable ? ' F7' : ''} F2 Alt+J Alt+V Alt+Y`}
                onKeyDown={handleKeyDown}
                className="focus-visible:ring-ring min-h-24 w-full flex-1 rounded focus-visible:ring-2 focus-visible:outline-none"
            />
            <div className="flex flex-wrap gap-2 px-1 pt-1 text-sm">
                <SpectrumMarkerReadout
                    label="Левый маркер выбранных спектров"
                    side="Левый маркер"
                    point={point(left)}
                    active={!selectingRight}
                />
                <SpectrumMarkerReadout
                    label="Правый маркер выбранных спектров"
                    side="Правый маркер"
                    point={point(right)}
                    active={selectingRight}
                />
            </div>
        </>
    )
}
