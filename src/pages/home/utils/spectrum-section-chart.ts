import type {BarSeriesOption, LineSeriesOption} from 'echarts/charts'
import type {GridComponentOption, TooltipComponentOption} from 'echarts/components'
import type {ComposeOption} from 'echarts/core'

import type {SpectrumAmplitudeBounds, SpectrumSectionPoint} from '../model/spectrum-display'
import {formatSpectrumNumber} from './spectrum-number'

type SectionChartOption = ComposeOption<
    BarSeriesOption | LineSeriesOption | GridComponentOption | TooltipComponentOption
>

const axisNumber = new Intl.NumberFormat('ru-RU', {
    maximumSignificantDigits: 3,
    useGrouping: false,
})

/** Собирает параметры столбиков и линии сечения по отсчётам и цветам темы. */
export function getSpectrumSectionChartOptions(
    points: SpectrumSectionPoint[],
    amplitudeBounds: SpectrumAmplitudeBounds | undefined,
    {
        axisText,
        gridColor,
        sectionColor,
        backgroundColor,
    }: {axisText: string; gridColor: string; sectionColor: string; backgroundColor?: string},
): SectionChartOption {
    // В AcsSliceView фон общий со спектром, шрифт шкал сечения независим.
    return {
        animation: false,
        backgroundColor,
        grid: {left: 38, right: 12, top: 10, bottom: 24},
        xAxis: {
            type: 'category',
            data: points.map(({key}) => key),
            axisLabel: {
                color: axisText,
                fontSize: 11,
                hideOverlap: true,
                formatter: (_key: string, index: number) => String(points[index]?.pointNo ?? '—'),
            },
            axisLine: {lineStyle: {color: gridColor}},
            axisTick: {show: false},
        },
        yAxis: {
            type: 'value',
            ...amplitudeBounds,
            splitNumber: 4,
            axisLabel: {
                color: axisText,
                fontSize: 11,
                formatter: (value: number) => axisNumber.format(value),
            },
            splitLine: {lineStyle: {color: gridColor}},
        },
        tooltip: {
            trigger: 'axis',
            renderMode: 'richText',
            axisPointer: {type: 'line'},
            formatter: (params) => {
                const item = Array.isArray(params) ? params[0] : params
                const point = item && points[item.dataIndex]
                if (!point) return ''
                const amplitude =
                    point.amplitude === null ? '—' : formatSpectrumNumber(point.amplitude)
                return [point.label.replace(/[{}]/g, ''), amplitude].join('\n')
            },
        },
        series: [
            {
                type: 'bar',
                barWidth: 3,
                data: points.map(({amplitude, color}) => ({
                    value: amplitude ?? '-',
                    itemStyle: {color},
                })),
            },
            {
                type: 'line',
                data: points.map(({amplitude}) => amplitude ?? '-'),
                lineStyle: {color: sectionColor, width: 1.5},
                showSymbol: false,
                silent: true,
                tooltip: {show: false},
            },
        ],
    }
}
