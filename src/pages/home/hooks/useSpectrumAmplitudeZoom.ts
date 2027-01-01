import type {EChartsType} from 'echarts/core'
import {useRef} from 'react'

type Bounds = {min: number; max: number}

/** Хранит масштаб Y и исходные границы оси для текущей частотной сетки спектра. */
export function useSpectrumAmplitudeZoom(grid: {top: number; bottom: number}) {
    const zoom = useRef<{factor: number; base: Bounds} | undefined>(undefined)

    function clearAmplitudeBase() {
        zoom.current = undefined
    }

    function applyAmplitudeFactor(chart: EChartsType, factor: number) {
        const previousFactor = zoom.current?.factor ?? 1
        if (factor === previousFactor) return false
        if (factor === 1) {
            clearAmplitudeBase()
            chart.setOption({yAxis: {min: undefined, max: undefined}})
            return true
        }

        let base = zoom.current?.base
        if (!base) {
            const axis = {yAxisIndex: 0}
            const min = chart.convertFromPixel(axis, chart.getHeight() - grid.bottom)
            const max = chart.convertFromPixel(axis, grid.top)
            if (typeof min !== 'number' || typeof max !== 'number') return false
            base = {min, max}
        }
        const min = base.min / factor
        const max = base.max / factor
        if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) return false

        zoom.current = {factor, base}
        chart.setOption({yAxis: {min, max}})
        return true
    }

    return {applyAmplitudeFactor, clearAmplitudeBase}
}
