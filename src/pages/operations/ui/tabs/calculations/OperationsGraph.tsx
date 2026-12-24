import {LineChart} from 'echarts/charts'
import {GridComponent} from 'echarts/components'
import {getInstanceByDom, init, use} from 'echarts/core'
import {CanvasRenderer} from 'echarts/renderers'
import {useEffect, useRef} from 'react'

import type {OperationsSpectrumSeries} from '../../../model/acoustic-series.ts'

use([LineChart, GridComponent, CanvasRenderer])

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
        console.log('[OperationsGraph] setOption data sample:', data.slice(0, 3), '... total:', data.length)
        console.log('[OperationsGraph] non-null count:', data.filter((d) => d[1] !== null).length)
        const maxX =
            series.amplitudes.length > 0
                ? series.origin + (series.amplitudes.length - 1) * series.step
                : series.origin + series.step

        chart.setOption({
            animation: false,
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
                style={{height: 'clamp(18rem, 50vh, 35rem)'}}
                className="flex w-full items-center justify-center text-sm text-gray-500"
            >
                Нет данных для отображения
            </div>
        )
    }

    return (
        <div
            ref={container}
            style={{height: 'clamp(18rem, 50vh, 35rem)'}}
            className="w-full"
        />
    )
}
