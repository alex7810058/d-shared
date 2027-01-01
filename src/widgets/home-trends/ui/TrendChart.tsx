import {LineChart} from 'echarts/charts'
import {
    DataZoomInsideComponent,
    GridComponent,
    TooltipComponent,
    MarkLineComponent,
} from 'echarts/components'
import {getInstanceByDom, init, use} from 'echarts/core'
import {CanvasRenderer} from 'echarts/renderers'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'

import {moveChartCursor} from '@/shared/lib/chart-cursor'
import {stepChartZoom} from '@/shared/lib/chart-zoom'
import {Button} from '@/shared/ui/button'
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuTrigger,
} from '@/shared/ui/context-menu'
import {DataState} from '@/shared/ui/data-state'
import {ScrollArea} from '@/shared/ui/scroll-area'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import {useTrendLineStyles} from '../hooks/useTrendLineStyles'
import {forecastKey, smoothedKey, trendLines} from '../utils/trend-lines'
import {nearestTrendPoint, nearestVisibleSample} from '../utils/trend-plot'
import {timeDelta, type TrendTime} from '../utils/trend-time'
import type {TrendForecasts, TrendSeries} from '../utils/trends'
import {TrendLineDialog} from './TrendLineDialog'
import {TrendPrint} from './TrendPrint'

use([
    LineChart,
    GridComponent,
    TooltipComponent,
    DataZoomInsideComponent,
    MarkLineComponent,
    CanvasRenderer,
])

const pointNumber = new Intl.NumberFormat('ru-RU', {maximumSignificantDigits: 21})
const displayNumber = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2})
const limitNumber = new Intl.NumberFormat('ru-RU', {maximumSignificantDigits: 7})
const dateTime = new Intl.DateTimeFormat('ru-RU', {dateStyle: 'short', timeStyle: 'medium'})
const axisTime = new Intl.DateTimeFormat('ru-RU', {timeStyle: 'medium'})
const axisDate = new Intl.DateTimeFormat('ru-RU', {dateStyle: 'short'})

// При одинаковом времени диагнозы разнесены по оси X в порядке номеров.
function comparePoints(a: PlotRow['points'][number], b: PlotRow['points'][number]) {
    return timeDelta(a, b) || (a.runId !== null && b.runId !== null ? a.runId - b.runId : 0)
}

function pointLabel(runId: number | null) {
    return runId === null ? 'Прогноз' : `Диагноз №${runId}`
}

function pointTime(point: TrendTime) {
    const date = new Date(point.time)
    const fraction = date.getMilliseconds() * 1000 + (point.micros ?? 0)
    return dateTime.format(date) + (fraction ? ',' + String(fraction).padStart(6, '0') : '')
}

export function TrendChart({
    series,
    userId,
    forecasts,
    showSmoothed = true,
}: {
    series: TrendSeries[]
    userId?: number
    forecasts?: TrendForecasts
    showSmoothed?: boolean
}) {
    const [activeKey, setActiveKey] = useState<string>()
    const {styles, edit, dialog} = useTrendLineStyles(userId)
    const [zoom, setZoom] = useState({start: 0, end: 100})
    const [verticalZoom, setVerticalZoom] = useState(1)
    const [cursor, setCursor] = useState<{key: string; index: number}>()
    const [fixedCursor, setFixed] = useState<{key: string; index: number}>()
    const [zoomRequest, setZoomRequest] = useState<{start: number; end: number}>()
    const [drag, setDrag] = useState<{start: number; startY: number; current: number}>()
    const [plotElement, setPlotElement] = useState<HTMLButtonElement | null>(null)
    const pickPoint = useRef<PickPoint>(null)
    const registerPickPoint = useCallback((pick: PickPoint | null) => {
        pickPoint.current = pick
    }, [])
    const legendRef = useRef<HTMLDivElement>(null)
    const [size, setSize] = useState({width: 720, height: 268})
    useEffect(() => {
        if (!plotElement) return
        function resetZoom(event: KeyboardEvent) {
            if (event.defaultPrevented || event.altKey || event.metaKey) return
            const target = event.target
            if (
                target instanceof Element &&
                !target.closest('[data-trends-workspace]') &&
                !plotElement!.closest('section')?.contains(target) &&
                target.closest('button, a, [tabindex], [role="tree"], [role="treeitem"]')
            )
                return
            if (
                target instanceof Element &&
                target.closest(
                    'input, textarea, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]',
                )
            )
                return
            if (
                document.querySelector(
                    '[role="dialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]',
                )
            )
                return
            const isRowShortcut =
                event.ctrlKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')
            const isJumpShortcut =
                event.ctrlKey &&
                !event.shiftKey &&
                (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
            if (
                (isRowShortcut || isJumpShortcut) &&
                target instanceof Node &&
                !plotElement!.closest('section')?.contains(target)
            ) {
                event.preventDefault()
                plotElement!.dispatchEvent(
                    new KeyboardEvent('keydown', {
                        key: event.key,
                        ctrlKey: event.ctrlKey,
                        shiftKey: event.shiftKey,
                        bubbles: true,
                        cancelable: true,
                    }),
                )
                return
            }
            if (event.key !== 'Escape' || event.ctrlKey) return
            event.preventDefault()
            if (event.shiftKey) {
                setVerticalZoom(1)
                return
            }
            setFixed(undefined)
            setDrag(undefined)
            setCursor(undefined)
            const range = {start: 0, end: 100}
            setZoom(range)
            setZoomRequest(range)
        }
        window.addEventListener('keydown', resetZoom, true)
        return () => window.removeEventListener('keydown', resetZoom, true)
    }, [plotElement])
    useEffect(() => {
        if (!plotElement) return
        const observer = new ResizeObserver(([entry]) => {
            if (!entry) return
            const width = Math.max(220, Math.floor(entry.contentRect.width))
            const height = Math.max(120, Math.floor(entry.contentRect.height))
            setSize((previous) =>
                previous.width === width && previous.height === height ? previous : {width, height},
            )
        })
        observer.observe(plotElement)
        return () => observer.disconnect()
    }, [plotElement])
    const {rows, bounds} = useMemo(
        () => trendLines(series, showSmoothed, forecasts, size, styles),
        [series, showSmoothed, forecasts, size, styles],
    )
    const selected = rows.find(({key}) => key === activeKey)
    const {left, right} = bounds
    function position(x: number) {
        return left === right ? 50 : ((x - left) / (right - left)) * 100
    }
    function inRange(point: PlotRow['points'][number]) {
        const percent = position(point.x)
        return percent >= zoom.start && percent <= zoom.end
    }
    const original =
        activeKey && !selected
            ? rows.find(({key}) => smoothedKey(key) === activeKey || forecastKey(key) === activeKey)
            : undefined
    if (original) {
        setActiveKey(original.key)
        setFixed(undefined)
        if (cursor && cursor.key === activeKey) {
            // После скрытия прогноза меняются границы времени, а масштаб сохраняется.
            const index =
                forecastKey(original.key) === activeKey
                    ? original.points.findLastIndex(inRange)
                    : cursor.index
            setCursor(index < 0 ? undefined : {key: original.key, index})
        }
    }
    const active = selected ?? original ?? rows[0]
    if (!active) {
        return (
            <DataState
                title={
                    series.length
                        ? 'Нет рассчитанных значений за период'
                        : 'Выберите показатели для графика'
                }
            />
        )
    }
    const pointIndex =
        cursor?.key === active.key ? Math.min(cursor.index, active.points.length - 1) : -1
    const activePoint = active.points[pointIndex]
    const fixedIndex = fixedCursor?.key === active.key ? fixedCursor.index : -1
    const fixed = active.points[fixedIndex]
    // Границы оси X меняются также при добавлении или снятии другой линии.
    if (activePoint && !inRange(activePoint)) {
        const index =
            position(activePoint.x) < zoom.start
                ? active.points.findIndex(inRange)
                : active.points.findLastIndex(inRange)
        setCursor(index < 0 ? undefined : {key: active.key, index})
        setFixed(undefined)
    } else if (fixed && !inRange(fixed)) {
        setFixed(undefined)
    }
    function selectRow(row: PlotRow) {
        setActiveKey(row.key)
        setFixed(undefined)
        if (!activePoint) {
            setCursor(undefined)
            return
        }
        // У исходного и сглаженного рядов одинаковые позиции даже при повторе ID.
        const corresponding = row.points[pointIndex]
        if (
            row.source === active?.source &&
            row.forecast === active.forecast &&
            corresponding &&
            inRange(corresponding)
        ) {
            setCursor({key: row.key, index: pointIndex})
            return
        }
        const nearest = nearestVisibleSample(row.points, activePoint, inRange)
        setCursor(nearest < 0 ? undefined : {key: row.key, index: nearest})
    }

    return (
        <section
            aria-label="Тренды выбранных показателей"
            onKeyDownCapture={(event) => {
                if (event.target instanceof Element && event.target.closest('[role="dialog"]'))
                    return
                if (
                    event.ctrlKey &&
                    !event.altKey &&
                    !event.metaKey &&
                    (event.key === 'ArrowUp' || event.key === 'ArrowDown')
                ) {
                    event.preventDefault()
                    const index = rows.findIndex((row) => row.key === active.key)
                    const next = Math.max(
                        0,
                        Math.min(rows.length - 1, index + (event.key === 'ArrowUp' ? -1 : 1)),
                    )
                    const row = rows[next]
                    if (row) {
                        selectRow(row)
                        legendRef.current
                            ?.querySelectorAll('tbody tr')
                            [next]?.scrollIntoView?.({block: 'nearest'})
                    }
                    return
                }
                if (event.altKey || event.metaKey || event.shiftKey) return
                if (event.ctrlKey && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                if (event.key === 'Enter' && event.target === plotElement && activePoint) {
                    event.preventDefault()
                    if (!fixed) {
                        setFixed({key: active.key, index: pointIndex})
                    } else if (activePoint.x > fixed.x) {
                        const span = right - left
                        if (span > 0) {
                            const range = {
                                start: ((fixed.x - left) / span) * 100,
                                end: ((activePoint.x - left) / span) * 100,
                            }
                            setZoomRequest(range)
                            setZoom(range)
                            setCursor({
                                key: active.key,
                                index: fixedIndex,
                            })
                            setFixed(undefined)
                        }
                    }
                    return
                }
                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                    event.preventDefault()
                    setVerticalZoom((value) => stepChartZoom(value, event.key === 'ArrowUp'))
                    return
                }
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                event.preventDefault()
                const visible = active.points.flatMap((point, index) =>
                    inRange(point) ? [index] : [],
                )
                if (!visible.length) return
                const minimum = fixed ? Math.max(visible[0]!, fixedIndex) : visible[0]!
                const maximum = visible[visible.length - 1]!
                const next = moveChartCursor(
                    event.key,
                    pointIndex,
                    minimum,
                    maximum,
                    event.ctrlKey ? 10 : 1,
                )
                if (next !== undefined) setCursor({key: active.key, index: next})
            }}
            className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 rounded border bg-[var(--workspace-window,var(--background))] p-3"
        >
            <div className="flex flex-wrap justify-between gap-2" aria-label="Выбранная точка">
                <div
                    className="flex min-w-0 flex-wrap items-center gap-2 text-sm"
                    aria-live="polite"
                >
                    <div className="flex max-w-full flex-nowrap items-center gap-3 overflow-x-auto rounded border px-2 py-0.5 whitespace-nowrap tabular-nums">
                        <span>X: {activePoint ? pointTime(activePoint) : '—'}</span>
                        <span>
                            Y: {activePoint ? displayNumber.format(activePoint.value) : '—'}
                        </span>
                    </div>
                    {activePoint && <p>{pointLabel(activePoint.runId)}</p>}
                    {active.upperLimit != null && (
                        <p className="text-sm">
                            Верхняя уставка — {limitNumber.format(active.upperLimit)}
                            {active.unit ? ' ' + active.unit : ''}
                        </p>
                    )}
                </div>
                <TrendPrint plot={plotElement} rows={rows} active={active} />
            </div>
            <Button
                type="button"
                variant="ghost"
                ref={setPlotElement}
                aria-label="График трендов по времени"
                onPointerDownCapture={(event) => {
                    if (event.button !== 0) return
                    const rect = event.currentTarget.getBoundingClientRect()
                    const x = event.clientX - rect.left
                    if (x < 72 || x > rect.width - 20) return
                    event.preventDefault()
                    event.stopPropagation()
                    event.currentTarget.focus()
                    event.currentTarget.setPointerCapture?.(event.pointerId)
                    setDrag({start: x, startY: event.clientY - rect.top, current: x})
                }}
                onPointerMoveCapture={(event) => {
                    if (!drag) return
                    event.stopPropagation()
                    const rect = event.currentTarget.getBoundingClientRect()
                    setDrag({
                        ...drag,
                        current: Math.max(72, Math.min(rect.width - 20, event.clientX - rect.left)),
                    })
                }}
                onPointerUpCapture={(event) => {
                    if (!drag) return
                    event.stopPropagation()
                    const rect = event.currentTarget.getBoundingClientRect()
                    const x = event.clientX - rect.left
                    const y = event.clientY - rect.top
                    const end = Math.max(72, Math.min(rect.width - 20, x))
                    if (Math.abs(end - drag.start) >= 5 && rect.width > 92) {
                        const percent = (x: number) =>
                            zoom.start + ((x - 72) / (rect.width - 92)) * (zoom.end - zoom.start)
                        const range = {
                            start: percent(Math.min(drag.start, end)),
                            end: percent(Math.max(drag.start, end)),
                        }
                        setZoom(range)
                        setZoomRequest(range)
                        setCursor(undefined)
                        setFixed(undefined)
                    } else if (Math.hypot(x - drag.start, y - drag.startY) < 5) {
                        const index = pickPoint.current?.(x, y)
                        if (index !== undefined) setCursor({key: active.key, index})
                    }
                    setDrag(undefined)
                }}
                onPointerCancel={() => setDrag(undefined)}
                className="relative block h-auto min-h-0 min-w-0 flex-1 rounded-none p-0 max-sm:min-h-60"
            >
                <TrendCanvas
                    rows={rows}
                    bounds={bounds}
                    activeKey={active.key}
                    pointIndex={pointIndex}
                    registerPickPoint={registerPickPoint}
                    onZoom={setZoom}
                    verticalZoom={verticalZoom}
                    fixedPoint={fixed}
                    zoomRequest={zoomRequest}
                    zoom={zoom}
                />
                {drag && (
                    <span
                        aria-hidden="true"
                        className="border-primary bg-primary/10 pointer-events-none absolute top-4 bottom-14 border-x"
                        style={{
                            left: Math.min(drag.start, drag.current),
                            width: Math.abs(drag.current - drag.start),
                        }}
                    />
                )}
            </Button>
            <ScrollArea
                ref={legendRef}
                className="max-h-48 shrink-0 rounded-md border"
                aria-label="Легенда"
            >
                <Table
                    className="border-separate border-spacing-0"
                    containerClassName="overflow-visible"
                >
                    <TableHeader className="bg-muted sticky top-0 z-10">
                        <TableRow>
                            <TableHead>Название</TableHead>
                            <TableHead>Минимум</TableHead>
                            <TableHead>Максимум</TableHead>
                            <TableHead>Среднее</TableHead>
                            <TableHead>Отклонение</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((row) => {
                            const values = row.points
                                .filter((point) => {
                                    return (
                                        inRange(point) &&
                                        (!activePoint ||
                                            comparePoints(point, fixed ?? activePoint) >= 0) &&
                                        (!fixed ||
                                            !activePoint ||
                                            comparePoints(point, activePoint) <= 0)
                                    )
                                })
                                .map((point) => point.value)
                            const average =
                                values.reduce((sum, value) => sum + value, 0) / values.length
                            const deviation =
                                values.length > 1
                                    ? Math.sqrt(
                                          values.reduce(
                                              (sum, value) => sum + (value - average) ** 2,
                                              0,
                                          ) /
                                              (values.length - 1),
                                      )
                                    : 0
                            const format = (value: number) =>
                                values.length ? displayNumber.format(value) : '—'
                            return (
                                <ContextMenu key={row.key}>
                                    <ContextMenuTrigger asChild>
                                        <TableRow
                                            data-state={
                                                row.key === active.key ? 'selected' : undefined
                                            }
                                            onClick={() => selectRow(row)}
                                            className="cursor-pointer"
                                        >
                                            <TableCell className="max-w-80 whitespace-normal">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    aria-pressed={row.key === active.key}
                                                    className="h-auto w-full justify-start text-left whitespace-normal hover:bg-transparent"
                                                >
                                                    <span
                                                        aria-hidden="true"
                                                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                                                        style={{
                                                            backgroundColor: row.source.color,
                                                        }}
                                                    />
                                                    {row.label}
                                                </Button>
                                            </TableCell>
                                            <TableCell>{format(Math.min(...values))}</TableCell>
                                            <TableCell>{format(Math.max(...values))}</TableCell>
                                            <TableCell>{format(average)}</TableCell>
                                            <TableCell>{format(deviation)}</TableCell>
                                        </TableRow>
                                    </ContextMenuTrigger>
                                    <ContextMenuContent>
                                        <ContextMenuItem onSelect={() => edit(row.source)}>
                                            Цвет, стиль…
                                        </ContextMenuItem>
                                    </ContextMenuContent>
                                </ContextMenu>
                            )
                        })}
                    </TableBody>
                </Table>
            </ScrollArea>
            {dialog && <TrendLineDialog {...dialog} />}
        </section>
    )
}

type PlotRow = ReturnType<typeof trendLines>['rows'][number]
type PickPoint = (x: number, y: number) => number | undefined

function TrendCanvas({
    rows,
    bounds,
    activeKey,
    pointIndex,
    registerPickPoint,
    onZoom,
    verticalZoom,
    fixedPoint,
    zoomRequest,
    zoom,
}: {
    rows: PlotRow[]
    bounds: ReturnType<typeof trendLines>['bounds']
    activeKey: string
    pointIndex: number
    registerPickPoint: (pick: PickPoint | null) => void
    onZoom: (range: {start: number; end: number}) => void
    verticalZoom: number
    fixedPoint?: PlotRow['points'][number]
    zoomRequest?: {start: number; end: number}
    zoom: {start: number; end: number}
}) {
    const [element, setElement] = useState<HTMLDivElement | null>(null)
    const [marker, setMarker] = useState<{x: number; y: number; bottom: number}>()
    const [fixedX, setFixedX] = useState<number>()
    const activeIndex = rows.findIndex((row) => row.key === activeKey)
    const active = rows[activeIndex]
    const activeColor = active?.source.color
    useEffect(() => {
        if (!element) return
        const chart = init(element, undefined, {renderer: 'canvas'})
        const observer = new ResizeObserver(() => chart.resize())
        observer.observe(element)
        return () => {
            observer.disconnect()
            chart.dispose()
        }
    }, [element])
    useEffect(() => {
        if (!element || !zoomRequest) return
        getInstanceByDom(element)?.dispatchAction({type: 'dataZoom', ...zoomRequest})
    }, [element, zoomRequest])
    useEffect(() => {
        if (!element) return
        const chart = getInstanceByDom(element)
        if (!chart) return
        const axes = rows.filter((row) => !row.colorKey)
        const level = active?.upperLimit
        const {first, last, left, right} = bounds
        const span = last === first ? 60000 : last - first
        const displayTime = (point: PlotRow['points'][number]) =>
            right === left
                ? point.time
                : first +
                  ((point.x - left) / (right - left)) * span -
                  (first === last ? span / 2 : 0)
        chart.setOption(
            {
                animation: false,
                tooltip: {trigger: 'item', confine: true},
                grid: {left: 72, right: 20, top: 16, bottom: 56},
                dataZoom: [
                    {
                        type: 'inside',
                        xAxisIndex: 0,
                        zoomOnMouseWheel: true,
                        moveOnMouseMove: false,
                        moveOnMouseWheel: false,
                    },
                ],
                xAxis: {
                    type: 'time',
                    min: first === last ? first - span / 2 : first,
                    max: first === last ? last + span / 2 : last,
                    minInterval:
                        (span * (zoom.end - zoom.start)) / 100 >= 60 * 86400000
                            ? 28 * 86400000
                            : undefined,
                    axisTick: {show: true},
                    axisLabel: {
                        hideOverlap: true,
                        color: '#374151',
                        fontSize: 12,
                        formatter: (value: number) =>
                            `${axisTime.format(first === last ? first : value)}\n${axisDate.format(first === last ? first : value)}`,
                    },
                },
                yAxis: axes.map(({key}) => {
                    const limit = key === (active?.colorKey ?? activeKey) ? level : undefined
                    return {
                        type: 'value',
                        show: key === (active?.colorKey ?? activeKey),
                        position: 'left',
                        scale: true,
                        axisLabel: {
                            formatter: (value: number) =>
                                value === limit
                                    ? limitNumber.format(value)
                                    : pointNumber.format(value),
                        },
                        min:
                            verticalZoom === 1 && limit == null
                                ? undefined
                                : ({min}: {min: number}) =>
                                      Math.min(min, limit ?? min, verticalZoom === 1 ? min : 0),
                        max:
                            verticalZoom === 1 && limit == null
                                ? undefined
                                : ({min, max}: {min: number; max: number}) => {
                                      if (verticalZoom === 1) return Math.max(max, limit ?? max)
                                      const low = Math.min(0, min, limit ?? min)
                                      const high = Math.max(0, max, limit ?? max)
                                      return low + (high - low || 1) / verticalZoom
                                  },
                    }
                }),
                series: rows.map((row) => {
                    const data: Array<[number, number | null]> = []
                    const samples: Array<PlotRow['points'][number] | undefined> = []
                    row.points.forEach((point, index) => {
                        const previous = row.points[index - 1]
                        if (previous && point.index > previous.index + 1) {
                            samples.push(undefined)
                            data.push([(displayTime(previous) + displayTime(point)) / 2, null])
                        }
                        samples.push(point)
                        data.push([displayTime(point), point.value])
                    })
                    return {
                        type: 'line',
                        yAxisIndex: row.source.index,
                        data,
                        connectNulls: false,
                        tooltip: {
                            formatter: ({dataIndex}: {dataIndex: number}) => {
                                const el = document.createElement('div')
                                const point = samples[dataIndex]
                                if (point) {
                                    const title = pointLabel(point.runId)
                                    el.className = 'whitespace-pre-line'
                                    el.textContent = [
                                        row.label,
                                        title,
                                        pointTime(point),
                                        [pointNumber.format(point.value), row.unit]
                                            .filter(Boolean)
                                            .join(' '),
                                    ].join('\n')
                                }
                                return el
                            },
                        },
                        markLine: {
                            silent: true,
                            symbol: 'none',
                            label: {show: false},
                            lineStyle: {color: '#ef6060', type: 'solid', width: 1.5},
                            data: row.key === activeKey && level != null ? [{yAxis: level}] : [],
                        },
                        symbol: 'circle',
                        symbolSize: (_value: unknown, params: {dataIndex: number}) =>
                            row.key === activeKey &&
                            row.points[pointIndex] &&
                            displayTime(row.points[pointIndex]) === data[params.dataIndex]?.[0] &&
                            row.points[pointIndex].value === data[params.dataIndex]?.[1]
                                ? 10
                                : 6,
                        itemStyle: {
                            color: row.source.color,
                            opacity: row.key === activeKey ? 1 : 0.45,
                        },
                        lineStyle: {
                            type: row.smoothed || row.forecast ? 'dashed' : row.source.stroke,
                            width: row.key === activeKey ? 3.5 : 1.5,
                            opacity: row.key === activeKey ? 1 : 0.45,
                        },
                    }
                }),
            },
            {replaceMerge: ['series', 'yAxis']},
        )
        const seriesIndex = rows.findIndex((row) => row.key === activeKey)
        const points = rows[seriesIndex]?.points ?? []
        const activePoint = points[pointIndex]
        const chartInstance = chart
        const chartElement = element
        function isInPlot(x: number, y: number) {
            // Преобразование ECharts может сдвинуть граничную точку на долю пикселя.
            const tolerance = 0.001
            return (
                x >= 72 - tolerance &&
                x <= chartElement.clientWidth - 20 + tolerance &&
                y >= 16 - tolerance &&
                y <= chartElement.clientHeight - 56 + tolerance
            )
        }
        function pointPixel(point: PlotRow['points'][number]) {
            const [x = NaN, y = NaN] = chartInstance.convertToPixel({seriesIndex}, [
                displayTime(point),
                point.value,
            ])
            return {x, y}
        }
        registerPickPoint((x, y) => {
            if (!isInPlot(x, y)) return
            return nearestTrendPoint(points, {x, y}, (point) => {
                if (fixedPoint && point.x < fixedPoint.x) return
                const pixel = pointPixel(point)
                if (isInPlot(pixel.x, pixel.y)) return pixel
            })
        })
        function updateMarker() {
            if (fixedPoint) {
                const {x} = pointPixel(fixedPoint)
                setFixedX(Number.isFinite(x) ? x : undefined)
            } else setFixedX(undefined)
            if (!activePoint) {
                setMarker(undefined)
                return
            }
            const {x, y} = pointPixel(activePoint)
            setMarker(isInPlot(x, y) ? {x, y, bottom: chartElement.clientHeight - 56} : undefined)
        }
        updateMarker()
        chart.off('datazoom')
        chart.on('datazoom', () => {
            const option = chart.getOption()
            const dataZoom = Array.isArray(option.dataZoom) ? option.dataZoom[0] : undefined
            if (!dataZoom || typeof dataZoom.start !== 'number' || typeof dataZoom.end !== 'number')
                return
            onZoom({start: dataZoom.start, end: dataZoom.end})
            updateMarker()
        })
        return () => {
            registerPickPoint(null)
            chart.off('datazoom')
        }
    }, [
        element,
        rows,
        bounds,
        active,
        activeKey,
        pointIndex,
        registerPickPoint,
        onZoom,
        verticalZoom,
        fixedPoint,
        zoom,
    ])
    return (
        <div className="relative size-full">
            <div ref={setElement} data-trend-canvas="" className="size-full" />
            {active?.unit && (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-4 bottom-14 left-0 flex rotate-180 items-center justify-center overflow-hidden text-xs whitespace-nowrap [writing-mode:vertical-rl]"
                    style={{color: activeColor}}
                >
                    {active.unit}
                </span>
            )}
            {marker && (
                <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
                    <line
                        x1={72}
                        y1={marker.y}
                        x2={marker.x}
                        y2={marker.y}
                        stroke={activeColor}
                        strokeWidth={1}
                    />
                    {fixedX != null && (
                        <line
                            x1={fixedX}
                            y1={16}
                            x2={fixedX}
                            y2={marker.bottom}
                            stroke={activeColor}
                            strokeWidth={1}
                            strokeDasharray="4 3"
                        />
                    )}
                    <line
                        x1={marker.x}
                        y1={marker.y}
                        x2={marker.x}
                        y2={marker.bottom}
                        stroke={activeColor}
                        strokeWidth={1}
                    />
                </svg>
            )}
        </div>
    )
}
