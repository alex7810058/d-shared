import {LineChart} from 'echarts/charts'
import {GridComponent} from 'echarts/components'
import {getInstanceByDom, init, use} from 'echarts/core'
import {CanvasRenderer} from 'echarts/renderers'
import {useEffect, useRef} from 'react'

use([LineChart, GridComponent, CanvasRenderer])

const axisLabels: Record<string, string> = {
    Hz: 'Частота, Гц',
    ms: 'Время, мс',
    s: 'Время, с',
    sample: 'Номер отсчёта',
}

const number = new Intl.NumberFormat('ru-RU', {
    maximumSignificantDigits: 6,
    useGrouping: false,
})

export interface GraphSeriesData {
    axis: {
        origin: number
        step: number
        unit: string
    }
    amplitudes: ArrayLike<number>
}

/** Рисует один ряд данных на графике ECharts. */
export function OperationsGraph({
    series,
    yLabel,
}: {
    series: GraphSeriesData
    yLabel: string
}) {
    const container = useRef<HTMLDivElement>(null)
    const empty = series.amplitudes.length === 0
    console.log('[OperationsGraph] render, empty:', empty, 'amplitudes.length:', series.amplitudes.length, 'axis:', series.axis)

    useEffect(() => {
        console.log('[OperationsGraph] effect1, empty:', empty, 'container:', container.current)
        if (empty) return
        const element = container.current
        if (!element) return
        const chart = init(element)
        console.log('[OperationsGraph] chart initialized')
        const observer = new ResizeObserver(() => chart.resize())
        observer.observe(element)
        chart.resize()
        return () => {
            observer.disconnect()
            chart.dispose()
        }
    }, [empty])

    useEffect(() => {
        console.log('[OperationsGraph] effect2, empty:', empty, 'container:', container.current)
        if (empty) return
        const element = container.current
        const chart = element && getInstanceByDom(element)
        console.log('[OperationsGraph] effect2 chart:', chart)
        if (!chart) return

        const {axis, amplitudes} = series
        const data: Array<[number, number | null]> = Array.from(
            amplitudes,
            (amplitude, index): [number, number | null] => [
                axis.origin + index * axis.step,
                Number.isFinite(amplitude) ? amplitude : null,
            ],
        )
        const maxX =
            amplitudes.length > 0
                ? axis.origin + (amplitudes.length - 1) * axis.step
                : axis.origin + axis.step

        chart.setOption({
            animation: false,
            grid: {top: 40, right: 24, bottom: 56, left: 80},
            xAxis: {
                type: 'value',
                name: axisLabels[axis.unit] ?? axis.unit,
                nameLocation: 'middle',
                nameGap: 32,
                min: axis.origin,
                max: maxX,
                minInterval: axis.unit === 'sample' ? 1 : undefined,
                axisLabel: {formatter: (value: number) => number.format(value)},
            },
            yAxis: {
                type: 'value',
                name: yLabel,
                nameLocation: 'middle',
                nameRotate: 90,
                nameGap: 56,
                axisLabel: {formatter: (value: number) => number.format(value)},
            },
            series: [
                {
                    type: 'line',
                    showSymbol: amplitudes.length === 1,
                    lineStyle: {width: 1.5},
                    data,
                },
            ],
        })
    }, [series, yLabel, empty])

    if (empty) {
        return (
            <div className="flex h-[clamp(18rem,50vh,35rem)] w-full items-center justify-center text-sm text-gray-500">
                Нет данных для отображения
            </div>
        )
    }

    return <div ref={container} className="h-[clamp(18rem,50vh,35rem)] w-full" />
}
