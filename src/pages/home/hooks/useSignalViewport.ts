import {useCallback, useEffect, useId, useRef} from 'react'

import type {SpectrumFrequencyRange, SpectrumSeries} from '../model/spectra'
import {panSpectrumRange} from '../utils/spectrum-pan'
import type {SpectrumScales} from './useSpectrumScales'

/** Восстанавливает участок сигнала и сообщает связанным графикам о масштабе по X. */
export function useSignalViewport(
    isSignal: boolean,
    axisUnit: SpectrumSeries['axisUnit'],
    bounds: SpectrumFrequencyRange,
    scales: SpectrumScales | undefined,
) {
    const saved = useRef<
        | {
              command: SpectrumScales['frequencyZoom']
              axisUnit: SpectrumSeries['axisUnit']
              range: SpectrumFrequencyRange
          }
        | undefined
    >(undefined)
    const chartId = useId()
    const command = scales?.frequencyZoom
    const register = isSignal ? scales?.setSignalViewportZoomed : undefined

    const setZoomed = useCallback(
        (zoomed: boolean) => {
            register?.(chartId, zoomed)
        },
        [register, chartId],
    )

    useEffect(() => {
        return () => register?.(chartId, false)
    }, [register, chartId])

    function restore() {
        const selected = command?.mode === 'detail' ? command.range : undefined
        const local = saved.current
        const range =
            local && local.command === command && local.axisUnit === axisUnit
                ? panSpectrumRange(local.range, bounds, 0)
                : undefined
        return range ?? selected
    }

    function save(range: SpectrumFrequencyRange) {
        saved.current = {command, axisUnit, range}
    }

    function clear() {
        saved.current = undefined
        setZoomed(false)
    }

    return {restore, save, clear, setZoomed}
}
