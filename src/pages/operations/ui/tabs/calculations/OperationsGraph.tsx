import {LineChart} from 'echarts/charts'
import {DataZoomInsideComponent, GridComponent, TooltipComponent} from 'echarts/components'
import {getInstanceByDom, init, use} from 'echarts/core'
import {CanvasRenderer} from 'echarts/renderers'
import {useEffect, useRef} from 'react'

import type {OperationsSpectrumSeries} from '../../../model/acoustic-series.ts'

use([LineChart, GridComponent, TooltipComponent, DataZoomInsideComponent, CanvasRenderer])

const axisLabels = {
    Hz: 'Частота, Гц',
    ms: 'Время, мс',
    s: 'Время, с',
    sample: 'Номер отсчёта',
} as const

const number = new Intl.NumberFormat('ru-RU', {
    maximumSignificantDigits: 6,
    useGrouping: false,
})

type GraphTooltipParam = {
    value?: unknown
    axisValue?: unknown
}

function formatTooltipValue(value: unknown): string {
    if (typeof value === 'number') return number.format(value)
    if (typeof value === 'string') return value
    return '—'
}

function formatGraphTooltip(params: unknown): string {
    const items: unknown[] = Array.isArray(params) ? params : [params]
    const first = items[0] as GraphTooltipParam | undefined
    if (!first) return ''
    const value = first.value
    const x = Array.isArray(value) ? value[0] : first.axisValue
    const y = Array.isArray(value) ? value[1] : value
    return `X: ${formatTooltipValue(x)}<br/>Y: ${formatTooltipValue(y)}`
}

/** Рисует один ряд расчётов. Упрощённый вариант графика главной страницы. */
export function OperationsGraph({
    series,
    amplitudeLabel,
}: {
    series: OperationsSpectrumSeries
    amplitudeLabel: string
}) {
    const container = useRef<HTMLDivElement>(null)
    const empty = series.amplitudes.length === 0

    useEffect(() => {
        if (empty) return
        const element = container.current
        if (!element) return
        const chart = init(element)
        const observer = new ResizeObserver(() => chart.resize())
        observer.observe(element)
        chart.resize()
        return () => {
            observer.disconnect()
            chart.dispose()
        }
    }, [empty])

    useEffect(() => {
        if (empty) return
        const element = container.current
        const chart = element && getInstanceByDom(element)
        if (!chart) return

        const data: Array<[number, number | null]> = Array.from(
            series.amplitudes,
            (amplitude, index): [number, number | null] => [
                series.origin + index * series.step,
                Number.isFinite(amplitude) ? amplitude : null,
            ],
        )
        const maxX =
            series.amplitudes.length > 0
                ? series.origin + (series.amplitudes.length - 1) * series.step
                : series.origin + series.step

        chart.setOption({
            animation: false,
            tooltip: {
                trigger: 'axis',
                formatter: formatGraphTooltip,
            },
            dataZoom: [
                {
                    type: 'inside',
                    xAxisIndex: 0,
                    filterMode: 'none',
                    zoomOnMouseWheel: true,
                    moveOnMouseMove: true,
                    moveOnMouseWheel: false,
                    preventDefaultMouseMove: true,
                },
            ],
            grid: {top: 40, right: 24, bottom: 56, left: 80},
            xAxis: {
                type: 'value',
                name: axisLabels[series.axisUnit as keyof typeof axisLabels] ?? series.axisUnit,
                nameLocation: 'middle',
                nameGap: 32,
                min: series.origin,
                max: maxX,
                minInterval: series.axisUnit === 'sample' ? 1 : undefined,
                axisLabel: {formatter: (value: number) => number.format(value)},
            },
            yAxis: {
                type: 'value',
                name: amplitudeLabel,
                nameLocation: 'middle',
                nameRotate: 90,
                nameGap: 56,
                axisLabel: {formatter: (value: number) => number.format(value)},
            },
            series: [
                {
                    type: 'line',
                    showSymbol: series.amplitudes.length === 1,
                    lineStyle: {width: 1.5},
                    data,
                },
            ],
        })
    }, [series, amplitudeLabel, empty])

    if (empty) {
        return (
            <div
                style={{height: '100%', minHeight: '12rem'}}
                className="flex w-full items-center justify-center text-sm text-gray-500"
            >
                Нет данных для отображения
            </div>
        )
    }

    return <div ref={container} style={{height: '100%', minHeight: '12rem'}} className="w-full" />
}
