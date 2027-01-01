import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {useSpectrumMarkers} from '../../hooks/useSpectrumMarkers'
import {useSpectrumScales} from '../../hooks/useSpectrumScales'
import type {SpectrumSeries} from '../../model/spectra'
import {SpectrumChart} from './SpectrumChart'

const setOption = vi.hoisted(() => vi.fn<(option: unknown) => void>())
const addGraphic = vi.hoisted(() => vi.fn<(item: {zlevel: number}) => void>())
const dispatch = vi.hoisted(() => vi.fn<(action: unknown) => void>())
const onChartEvent = vi.hoisted(() =>
    vi.fn<(name: string, handler: (point: {offsetX: number; offsetY: number}) => void) => void>(),
)
vi.mock('echarts/core', async (original) => ({
    ...(await original<typeof import('echarts/core')>()),
    use: vi.fn<() => void>(),
    init: () => ({
        setOption,
        dispatchAction: dispatch,
        resize: vi.fn<() => void>(),
        dispose: vi.fn<() => void>(),
        on: vi.fn<() => void>(),
        getZr: () => ({
            on: onChartEvent,
            off: vi.fn<() => void>(),
            add: addGraphic,
        }),
        getHeight: () => 320,
        getWidth: () => 640,
        containPixel: () => true,
        convertToPixel: (_axis: unknown, value: number) => value,
        convertFromPixel: (_axis: unknown, value: number) => value,
    }),
    getInstanceByDom: () => ({
        setOption,
        dispatchAction: dispatch,
        getHeight: () => 320,
        convertFromPixel: (_axis: unknown, value: number) => value,
    }),
}))

afterEach(() => {
    vi.restoreAllMocks()
    setOption.mockClear()
    addGraphic.mockClear()
    dispatch.mockClear()
    onChartEvent.mockClear()
})

test('совмещает три сигнала на общей оси и сохраняет масштаб при выборе активной кривой', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const first: SpectrumSeries = {
        axisUnit: 'ms',
        origin: 0,
        step: 1,
        amplitudes: new Float32Array([1, 2, 3]),
    }
    const second: SpectrumSeries = {
        axisUnit: 'ms',
        origin: -2,
        step: 2,
        amplitudes: new Float32Array([4, 5, 6, 7]),
    }
    const third: SpectrumSeries = {
        axisUnit: 'ms',
        origin: 1,
        step: 2,
        amplitudes: new Float32Array([8, 9, 10, 11]),
    }
    const others = [
        {key: 'b', color: '#b00000', series: second},
        {key: 'c', color: '#007000', series: third},
    ]
    const chart = (series: SpectrumSeries, signalCurves: typeof others, color: string) => (
        <SpectrumChart
            series={series}
            signalCurves={signalCurves}
            color={color}
            recordName="сигнала"
            amplitudeLabel="Амплитуда"
            unit="мм/с"
            isSignal
            fillPanel={false}
        />
    )
    const view = render(chart(first, others, '#0000ff'))
    const firstPlot = setOption.mock.calls
        .map(
            ([option]) =>
                option as {
                    xAxis?: {min?: number; max?: number}
                    series?: {lineStyle?: {color?: string}; data?: unknown; silent?: boolean}[]
                },
        )
        .find((option) => option.xAxis)!
    expect(firstPlot.xAxis).toMatchObject({min: -2, max: 7})
    // Указатель перемещает общий маркер, но не поднимает линию под ним.
    expect(firstPlot.series?.map((row) => row.silent)).toEqual([true, true, true])
    expect(firstPlot.series).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                lineStyle: expect.objectContaining({color: '#0000ff'}),
                data: [
                    [0, 1],
                    [1, 2],
                    [2, 3],
                ],
            }),
            expect.objectContaining({
                lineStyle: expect.objectContaining({color: '#b00000'}),
                data: [
                    [-2, 4],
                    [0, 5],
                    [2, 6],
                    [4, 7],
                ],
            }),
            expect.objectContaining({
                lineStyle: expect.objectContaining({color: '#007000'}),
                data: [
                    [1, 8],
                    [3, 9],
                    [5, 10],
                    [7, 11],
                ],
            }),
        ]),
    )
    const marker = screen.getByRole('slider', {name: 'Маркер сигнала'})
    // Линии и точки обоих маркеров рисуются поверх неподвижных кривых на отдельном холсте.
    expect(addGraphic.mock.calls.map(([item]) => item.zlevel)).toEqual([1, 1, 1, 1])
    const draws = setOption.mock.calls.length
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('1,00 мм/с')
    marker.focus()
    fireEvent.keyDown(marker, {key: 'ArrowRight'})
    expect(setOption).toHaveBeenCalledTimes(draws)
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('1,00 мс')
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('2,00 мм/с')
    fireEvent.wheel(marker, {deltaY: -120, clientX: 2, clientY: 100})
    expect(dispatch).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 0, endValue: 4.5}),
    )
    const after = [
        {key: 'a', color: '#0000ff', series: first},
        {key: 'c', color: '#007000', series: third},
    ]
    view.rerender(chart(second, after, '#b00000'))
    await waitFor(() =>
        expect(
            setOption.mock.calls
                .map(
                    ([option]) => option as {dataZoom?: {startValue?: number; endValue?: number}[]},
                )
                .filter((option) => option.dataZoom)
                .at(-1)?.dataZoom?.[0],
        ).toMatchObject({startValue: 0, endValue: 4.5}),
    )
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('1,00 мс')
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('6,00 мм/с')
    const click = onChartEvent.mock.calls.filter(([name]) => name === 'click').at(-1)?.[1]
    click?.({offsetX: 4.5, offsetY: 100})
    await waitFor(() =>
        expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('4,50 мс'),
    )
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('—')
    fireEvent.keyDown(marker, {key: 'Home'})
    fireEvent.keyDown(marker, {key: 'End'})
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('4,50 мс')
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('—')
})

test('выбранные на разных графиках границы остаются общими при разном шаге и длине', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const short: SpectrumSeries = {
        axisUnit: 'ms',
        origin: 0,
        step: 2,
        amplitudes: Float32Array.of(1, 2, 3),
    }
    const long = {...short, step: 1, amplitudes: Float32Array.from({length: 11}, (_, i) => i)}
    const curves = [{key: 'short', color: '#0000ff', series: short}]

    function Pair({lowerSeries = long}: {lowerSeries?: SpectrumSeries}) {
        const markers = useSpectrumMarkers(0)
        const scales = useSpectrumScales()
        const common = {linkedMarkers: markers, scales, isSignal: true, fillPanel: true}
        return (
            <>
                <output aria-label="Y">{scales.amplitudeFactor}</output>
                <SpectrumChart
                    {...common}
                    series={short}
                    recordName="сигнала"
                    amplitudeLabel="Амплитуда"
                />
                <SpectrumChart
                    {...common}
                    series={lowerSeries}
                    signalCurves={curves}
                    recordName="выбранных сигналов"
                    amplitudeLabel="Амплитуда"
                />
            </>
        )
    }

    const view = render(<Pair />)
    const upper = screen.getByRole('slider', {name: 'Маркер сигнала'})
    const lower = screen.getByRole('slider', {name: 'Маркер выбранных сигналов'})
    fireEvent.doubleClick(upper, {button: 0, clientX: 2, clientY: 100})
    lower.focus()
    fireEvent.keyDown(lower, {key: 'ArrowRight'})
    expect(upper).toHaveAttribute('aria-valuetext', expect.stringContaining('3,00 мс'))

    dispatch.mockClear()
    fireEvent.doubleClick(lower, {button: 0, clientX: 7, clientY: 100})
    expect(
        dispatch.mock.calls.filter(([action]) => (action as {type?: string}).type === 'dataZoom'),
    ).toEqual(Array(2).fill([expect.objectContaining({startValue: 2, endValue: 7})]))

    dispatch.mockClear()
    fireEvent.keyDown(lower, {key: 'ArrowRight'})
    expect(dispatch.mock.calls.slice(-2)).toEqual(
        Array(2).fill([expect.objectContaining({startValue: 3, endValue: 8})]),
    )
    fireEvent.keyDown(lower, {key: 'ArrowLeft'})
    dispatch.mockClear()
    fireEvent.wheel(upper, {deltaY: 120, clientX: 3, clientY: 100})
    expect(dispatch).not.toHaveBeenCalled()

    fireEvent.keyDown(lower, {key: 'ArrowUp'})
    expect(screen.getByLabelText('Y')).toHaveTextContent('2')
    fireEvent.keyDown(lower, {key: 'Escape'})
    expect(dispatch.mock.calls.slice(-2)).toEqual(
        Array(2).fill([expect.objectContaining({start: 0, end: 100})]),
    )
    expect(screen.getByLabelText('Y')).toHaveTextContent('2')
    fireEvent.keyDown(lower, {key: 'Escape', repeat: true})
    expect(screen.getByLabelText('Y')).toHaveTextContent('2')
    fireEvent.keyDown(lower, {key: 'Escape'})
    expect(screen.getByLabelText('Y')).toHaveTextContent('1')

    fireEvent.wheel(lower, {deltaY: -120, clientX: 5, clientY: 100})
    upper.focus()
    fireEvent.keyDown(upper, {key: 'ArrowUp'})
    fireEvent.keyDown(upper, {key: 'Escape'})
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({start: 0, end: 100}))
    expect(screen.getByLabelText('Y')).toHaveTextContent('2')
    fireEvent.keyDown(upper, {key: 'Escape'})
    expect(screen.getByLabelText('Y')).toHaveTextContent('1')

    fireEvent.doubleClick(upper, {button: 0, clientX: 2, clientY: 100})
    fireEvent.wheel(lower, {deltaY: -120, clientX: 5, clientY: 100})
    fireEvent.keyDown(upper, {key: 'ArrowUp'})
    fireEvent.keyDown(upper, {key: 'Escape'})
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({start: 0, end: 100}))
    expect(screen.getByLabelText('Y')).toHaveTextContent('2')
    fireEvent.keyDown(upper, {key: 'Escape'})
    expect(screen.getByLabelText('Y')).toHaveTextContent('1')

    fireEvent.doubleClick(upper, {button: 0, clientX: 2, clientY: 100})
    fireEvent.doubleClick(lower, {button: 0, clientX: 7, clientY: 100})
    fireEvent.wheel(lower, {deltaY: 120, clientX: 5, clientY: 100})
    setOption.mockClear()
    view.rerender(<Pair lowerSeries={short} />)
    expect(setOption).toHaveBeenCalledWith(
        expect.objectContaining({
            dataZoom: [expect.objectContaining({startValue: 2, endValue: 7})],
        }),
    )
})

test('на оси отсчётов перетаскивание сохраняет ширину участка и не перемещает маркер', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const series: SpectrumSeries = {
        axisUnit: 'sample',
        origin: 0,
        step: 1,
        amplitudes: Float32Array.from({length: 101}, (_, i) => i),
    }
    render(
        <SpectrumChart
            series={series}
            recordName="сигнала"
            amplitudeLabel="Амплитуда"
            isSignal
            fillPanel={false}
        />,
    )
    const chart = screen.getByRole('slider', {name: 'Маркер сигнала'})
    fireEvent.wheel(chart, {deltaY: -120, clientX: 50, clientY: 100})
    expect(dispatch).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 25, endValue: 75}),
    )
    const drag = {pointerId: 1, pointerType: 'mouse', button: 0, clientY: 100}
    fireEvent.pointerDown(chart, {...drag, buttons: 1, clientX: 200})
    fireEvent.pointerMove(chart, {...drag, buttons: 1, clientX: 600})
    fireEvent.pointerUp(chart, {...drag, buttons: 0, clientX: 600})
    expect(fireEvent.click(chart, {button: 0, detail: 1, clientX: 600, clientY: 100})).toBe(false)
    expect(dispatch).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 0, endValue: 50}),
    )
    expect(chart).toHaveAttribute('aria-valuenow', '0')
    fireEvent.doubleClick(chart, {button: 0, clientX: 25, clientY: 100})
    expect(chart).not.toHaveAttribute('aria-valuetext', expect.stringContaining('Правый маркер'))
})

test('одиночный сигнал подтверждает границы в миллисекундах при ненулевом начале', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const series: SpectrumSeries = {
        axisUnit: 'ms',
        origin: 1,
        step: 2,
        amplitudes: Float32Array.of(1, 2, 3, 4, 5),
    }
    render(
        <SpectrumChart
            series={series}
            statistics={{units: 1, upperFrequency: 200, cycleMs: 1.25}}
            recordName="сигнала"
            amplitudeLabel="Амплитуда"
            isSignal
            fillPanel={false}
        />,
    )
    const chart = screen.getByRole('slider', {name: 'Маркер сигнала'})
    fireEvent.doubleClick(chart, {button: 0, clientX: 3, clientY: 100})
    expect(chart).toHaveAttribute('aria-valuetext', expect.stringContaining('3,00 мс'))
    fireEvent.keyDown(chart, {key: 'ArrowRight'})
    fireEvent.keyDown(chart, {key: 'Enter'})
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({startValue: 3, endValue: 5}))
    const readings = screen.getByLabelText('Показатели сигнала')
    expect(readings).toHaveTextContent(/СКЗ\s*0,8344\s*Цикл, мс\s*1,25/)
    fireEvent.keyDown(chart, {key: 'ArrowRight'})
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({startValue: 5, endValue: 7}))
    expect(readings).toHaveTextContent(/СКЗ\s*0\s*Цикл, мс\s*1,25/)
})
