import {BarChart, LineChart} from 'echarts/charts'
import {GridComponent, TooltipComponent} from 'echarts/components'
import {init, use} from 'echarts/core'
import {CanvasRenderer} from 'echarts/renderers'
import {useEffect, useRef} from 'react'

import type {SpectrumAmplitudeBounds, SpectrumSectionPoint} from '../model/spectrum-display'
import {getSpectrumSectionChartOptions} from '../utils/spectrum-section-chart'
import {observeSpectrumChartSize} from './spectrum-chart-resize'
import {useSpectrumAppearance} from './useSpectrumAppearance'

use([BarChart, LineChart, GridComponent, TooltipComponent, CanvasRenderer])

/** Рисует столбики сечения и соединяющую их вершины линию. */
export function useSpectrumSectionChart(
    points: SpectrumSectionPoint[],
    amplitudeBounds: SpectrumAmplitudeBounds | undefined,
) {
    const backgroundColor = useSpectrumAppearance()?.spectrumBackground
    const container = useRef<HTMLDivElement>(null)
    const chart = useRef<ReturnType<typeof init> | undefined>(undefined)

    useEffect(() => {
        const element = container.current
        if (!element) return
        const instance = init(element)
        chart.current = instance
        const disconnect = observeSpectrumChartSize(element, () => instance.resize())
        return () => {
            disconnect()
            instance.dispose()
            chart.current = undefined
        }
    }, [])

    useEffect(() => {
        if (!container.current) return
        const styles = getComputedStyle(container.current)
        const options = getSpectrumSectionChartOptions(points, amplitudeBounds, {
            axisText: styles.getPropertyValue('--muted-foreground').trim(),
            gridColor: styles.getPropertyValue('--border').trim(),
            sectionColor: styles.getPropertyValue('--destructive').trim() || '#c2413b',
            backgroundColor,
        })
        chart.current?.setOption(options, {notMerge: true})
    }, [points, amplitudeBounds, backgroundColor])

    return container
}
