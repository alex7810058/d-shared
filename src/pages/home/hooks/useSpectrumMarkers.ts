import {useState} from 'react'

import type {SpectrumFrequencyRange, SpectrumSeries} from '../model/spectra'
import {shiftSpectrumZone} from '../utils/spectrum-pan'
import type {SpectrumScales} from './useSpectrumScales'

function initialMarkers(coordinate: number) {
    return {left: coordinate, right: coordinate, selectingRight: false, showRight: false}
}

/** Хранит общие координаты маркеров и управляет выбором границ. */
export function useSpectrumMarkers(initialCoordinate?: number) {
    const [value, setValue] = useState<ReturnType<typeof initialMarkers> | null>(() =>
        initialCoordinate === undefined ? null : initialMarkers(initialCoordinate),
    )
    const markers = value ?? initialMarkers(initialCoordinate ?? 0)
    if (value === null && initialCoordinate !== undefined) setValue(markers)
    const {left, right, selectingRight, showRight} = markers
    const active = selectingRight ? right : left

    function limit(coordinate: number) {
        if (selectingRight) return Math.max(left, coordinate)
        return showRight ? Math.min(right, coordinate) : coordinate
    }

    function select(coordinate: number) {
        setValue((previous) => {
            const current = previous ?? markers
            const side = current.selectingRight ? 'right' : 'left'
            const next = current.selectingRight
                ? Math.max(current.left, coordinate)
                : current.showRight
                  ? Math.min(current.right, coordinate)
                  : coordinate
            return current[side] === next ? current : {...current, [side]: next}
        })
    }

    function confirm(coordinate = active) {
        if (!selectingRight) {
            const start = limit(coordinate)
            setValue({left: start, right: start, selectingRight: true, showRight: true})
            return
        }
        if (coordinate <= left) {
            select(left)
            return
        }
        setValue({left, right: coordinate, selectingRight: false, showRight: true})
        return {start: left, end: coordinate}
    }

    function moveZone(
        key: string,
        step: number,
        grid: Pick<SpectrumSeries, 'origin' | 'step'>,
        bounds: SpectrumFrequencyRange,
        scales: SpectrumScales,
    ) {
        const zoom = scales.frequencyZoom
        if (!showRight || selectingRight || zoom?.mode !== 'detail') return false
        const range = shiftSpectrumZone(
            zoom.range,
            key === 'ArrowLeft' ? -step : step,
            grid,
            bounds,
        )
        if (range) {
            setValue({...markers, left: range.start, right: range.end})
            scales.showDetail(range)
        }
        return true
    }

    function cancelSelection() {
        setValue((previous) =>
            previous ? {...previous, selectingRight: false, showRight: false} : previous,
        )
    }

    function rescale(factor: number) {
        if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return
        setValue((previous) =>
            previous
                ? {...previous, left: previous.left * factor, right: previous.right * factor}
                : previous,
        )
    }

    return {...markers, active, limit, select, confirm, moveZone, cancelSelection, rescale}
}

export type SpectrumMarkers = ReturnType<typeof useSpectrumMarkers>
