import {useCallback, useRef, useState} from 'react'

import {stepChartZoom} from '@/shared/lib/chart-zoom'

import type {SpectrumFrequencyRange} from '../model/spectra'

type FrequencyZoom = {mode: 'detail'; range: SpectrumFrequencyRange} | {mode: 'full'}

/** Связывает команды масштабирования, сохраняя отдельные шкалы спектра и обзора. */
export function useSpectrumScales() {
    const [frequencyZoom, setFrequencyZoom] = useState<FrequencyZoom>()
    const [amplitudeFactor, setAmplitudeFactor] = useState(1)
    const [overviewViewport, setOverviewViewport] = useState<SpectrumFrequencyRange>()
    const upperViewport = useRef<SpectrumFrequencyRange | undefined>(undefined)

    const signalViewports = useRef<Set<string> | undefined>(undefined)

    const setSignalViewportZoomed = useCallback((chart: string, zoomed: boolean) => {
        if (zoomed) (signalViewports.current ??= new Set()).add(chart)
        else signalViewports.current?.delete(chart)
    }, [])

    function hasSignalViewportZoom() {
        return Boolean(signalViewports.current?.size)
    }

    function showDetail(range: SpectrumFrequencyRange) {
        upperViewport.current = undefined
        setOverviewViewport(undefined)
        setFrequencyZoom({mode: 'detail', range})
    }

    function showFullFrequency() {
        upperViewport.current = undefined
        setOverviewViewport(undefined)
        setFrequencyZoom({mode: 'full'})
    }

    function zoomAmplitude(zoomIn: boolean) {
        setAmplitudeFactor((factor) => stepChartZoom(factor, zoomIn))
    }

    function reset() {
        showFullFrequency()
        setAmplitudeFactor(1)
    }

    function getUpperViewport() {
        return upperViewport.current
    }

    function setUpperViewport(range: SpectrumFrequencyRange | undefined) {
        upperViewport.current = range
    }

    function rescale(factor: number) {
        if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return
        const viewport = upperViewport.current
        if (viewport) {
            upperViewport.current = {start: viewport.start * factor, end: viewport.end * factor}
        }
        setOverviewViewport((current) =>
            current ? {start: current.start * factor, end: current.end * factor} : current,
        )
        setFrequencyZoom((current) =>
            current?.mode === 'detail'
                ? {
                      ...current,
                      range: {start: current.range.start * factor, end: current.range.end * factor},
                  }
                : current,
        )
    }

    return {
        frequencyZoom,
        amplitudeFactor,
        overviewViewport,
        setOverviewViewport,
        setSignalViewportZoomed,
        hasSignalViewportZoom,
        showDetail,
        showFullFrequency,
        zoomAmplitude,
        reset,
        getUpperViewport,
        setUpperViewport,
        rescale,
    }
}

export type SpectrumScales = ReturnType<typeof useSpectrumScales>
