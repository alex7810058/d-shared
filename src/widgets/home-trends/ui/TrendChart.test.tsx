import {act, render, screen, fireEvent, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeAll, describe, expect, it, vi} from 'vitest'

import {TrendChart} from './TrendChart'

const {handlers, setOption, dispatchAction, convertToPixel} = vi.hoisted(() => ({
    convertToPixel: vi.fn<(_finder: {seriesIndex: number}, point: [number, number]) => number[]>(
        () => [100, 80],
    ),
    dispatchAction: vi.fn<(action: unknown) => void>(),
    setOption: vi.fn<
        (option: {
            yAxis: Array<{max?: (extent: {min: number; max: number}) => number}>
            series: Array<{
                tooltip: {formatter: (params: {dataIndex: number}) => HTMLElement}
                itemStyle: {color: string}
                lineStyle: {type: string}
                yAxisIndex: number
                data: [number, number | null][]
            }>
            xAxis: {
                axisTick?: {show: boolean}
                axisLabel?: {formatter: (value: number) => string}
            }
        }) => void
    >(),
    handlers: {} as Record<string, () => void>,
}))

vi.mock('echarts/core', () => ({
    use: vi.fn<() => void>(),
    getInstanceByDom: () => ({
        convertToPixel,
        getOption: () => ({dataZoom: [{start: 0, end: 30}]}),
        setOption,
        dispatchAction,
        resize: vi.fn<() => void>(),
        dispose: vi.fn<() => void>(),
        on: (name: string, handler: () => void) => {
            handlers[name] = handler
        },
        off: vi.fn<() => void>(),
    }),
    init: () => ({
        setOption: vi.fn<() => void>(),
        resize: vi.fn<() => void>(),
        dispose: vi.fn<() => void>(),
        on: vi.fn<() => void>(),
        off: vi.fn<() => void>(),
    }),
}))

beforeAll(() => {
    vi.stubGlobal('PointerEvent', MouseEvent)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(720)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(268)
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        },
    )
})

describe('TrendChart', () => {
    it('подписывает уставку с точностью печатной формы, сохраняя значение на графике', () => {
        const upperLimit = Math.fround(14.2)
        const points = [{runId: 1, index: 0, time: 1000, value: 2.34}]
        const series = [{key: 'u', label: 'В.Виброскорость/2', unit: 'мм/с', points, upperLimit}]
        render(<TrendChart series={series} />)
        expect(screen.getByText('Верхняя уставка — 14,2 мм/с')).toBeVisible()
        expect(setOption.mock.lastCall?.[0].yAxis[0]?.max?.({min: 0, max: 3})).toBe(upperLimit)
    })

    it('из легенды прогноза меняет цвет всей группы и стиль исходной линии, сохраняет их только для пользователя', async () => {
        const user = userEvent.setup()
        const points = [{runId: 1, index: 0, time: 1000, value: 3}]
        const series = [{key: 'param', label: 'ДП опоры', points}]
        const forecasts = new Map([
            [
                'param',
                {
                    model: 'линейная',
                    points: [
                        {time: 1000, value: 3},
                        {time: 2000, value: 4},
                    ],
                },
            ],
        ])
        const chart = (userId: number) => (
            <TrendChart key={userId} userId={userId} series={series} forecasts={forecasts} />
        )
        const {rerender} = render(chart(23))
        fireEvent.contextMenu(screen.getByRole('button', {name: 'ДП опоры (линейная)'}))
        await user.click(await screen.findByRole('menuitem', {name: 'Цвет, стиль…'}))
        const dialog = within(await screen.findByRole('dialog', {name: 'Свойства линии тренда'}))
        await user.click(dialog.getByRole('combobox', {name: 'Цвет линии'}))
        await user.click(await screen.findByRole('option', {name: 'Красный'}))
        await user.click(dialog.getByRole('combobox', {name: 'Стиль линии'}))
        await user.click(await screen.findByRole('option', {name: 'Точки'}))
        await user.click(dialog.getByRole('button', {name: 'ОК'}))
        const lines = () => setOption.mock.lastCall![0].series
        expect(lines().map((line) => line.itemStyle.color)).toEqual([
            '#ff0000',
            '#ff0000',
            '#ff0000',
        ])
        expect(lines().map((line) => line.lineStyle.type)).toEqual(['dotted', 'dashed', 'dashed'])
        rerender(chart(24))
        expect(lines()[0]!.itemStyle.color).not.toBe('#ff0000')
        rerender(chart(23))
        expect(lines()[0]!.itemStyle.color).toBe('#ff0000')
        expect(lines()[0]!.lineStyle.type).toBe('dotted')
    })
    it('показывает прогноз с моделью на оси исходного ряда, оставляет разрывы и возвращает курсор к последнему замеру', () => {
        const halfDay = 43_200_000
        const series = [
            {key: 'a', label: 'Без прогноза', points: [{runId: 1, time: 0, index: 0, value: 100}]},
            {
                key: 'b',
                label: 'ДП',
                upperLimit: 12,
                points: [
                    {runId: 1, time: 0, index: 0, value: 2},
                    {runId: 3, time: halfDay, index: 2, value: 5},
                ],
            },
        ]
        const forecasts = new Map([
            [
                'b',
                {
                    model: 'степенная',
                    points: [
                        {time: halfDay, value: 5},
                        {time: halfDay * 2, value: 7},
                        {time: halfDay * 4, value: 9},
                    ],
                },
            ],
        ])
        const {rerender} = render(
            <TrendChart series={series} showSmoothed={false} forecasts={forecasts} />,
        )
        fireEvent.click(screen.getByRole('button', {name: 'ДП (степенная)'}))
        const options = setOption.mock.lastCall![0]
        expect(options.yAxis).toHaveLength(2)
        expect(options.yAxis[1]).toMatchObject({show: true})
        expect(options.series.map((row) => row.yAxisIndex)).toEqual([0, 1, 1])
        expect(options.series[2]).toMatchObject({markLine: {data: [{yAxis: 12}]}})
        expect(options.series[1]).toMatchObject({markLine: {data: []}})
        expect(screen.getByText('Верхняя уставка — 12')).toBeInTheDocument()
        expect(options.series[2]!.itemStyle.color).toBe(options.series[1]!.itemStyle.color)
        expect(options.series[2]!.lineStyle.type).toBe('dashed')
        expect(options.series[1]!.data.map(([, value]) => value)).toEqual([2, null, 5])
        expect(options.series[2]!.data.map(([, value]) => value)).toEqual([5, 7, null, 9])
        expect(options.series[2]!.data[0]).toEqual(options.series[1]!.data.at(-1))
        fireEvent.keyDown(screen.getByRole('button', {name: 'График трендов по времени'}), {
            key: 'End',
        })
        expect(screen.getByText(/^Y: 9$/)).toBeInTheDocument()
        expect(screen.getByLabelText('Выбранная точка')).not.toHaveTextContent('Диагноз №')
        expect(options.series[2]!.tooltip.formatter({dataIndex: 3}).textContent).toContain(
            'Прогноз',
        )
        rerender(<TrendChart series={series} showSmoothed={false} />)
        expect(screen.getByRole('button', {name: 'ДП'})).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByText(/^Y: 5$/)).toBeInTheDocument()
    })
    it('переключается между точками по обе стороны разрыва', () => {
        render(
            <TrendChart
                series={[
                    {
                        key: 'one',
                        label: 'Параметр',
                        points: [
                            {runId: 1, time: 1000, index: 0, value: 1},
                            {runId: 4, time: 4123, micros: 456, index: 3, value: 4.126789},
                            {runId: 5, time: 5000, index: 4, value: 5},
                        ],
                    },
                ]}
            />,
        )
        const chart = screen.getByRole('button', {name: 'График трендов по времени'})
        const coordinates = screen.getByLabelText('Выбранная точка')
        expect(within(coordinates).getByText(/^X: —$/)).toBeInTheDocument()
        expect(within(coordinates).getByText(/^Y: —$/)).toBeInTheDocument()
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        const x = within(coordinates).getByText(/^X:/)
        const y = within(coordinates).getByText(/^Y:/)
        expect(x).toHaveTextContent(/^X: .*\d{2}:\d{2}:01$/)
        expect(y).toHaveTextContent(/^Y: 1$/)
        expect(x.nextElementSibling).toBe(y)
        expect(x.parentElement).toHaveClass('flex-nowrap', 'whitespace-nowrap')
        expect(coordinates).toHaveTextContent('Диагноз №1')
        const tip = setOption.mock.lastCall![0].series[0]!.tooltip.formatter({dataIndex: 2})
        expect(tip.textContent).toContain('Диагноз №4')
        expect(tip.textContent).toContain('04,123456')
        expect(tip.textContent).toContain('4,126789')
        expect(coordinates.nextElementSibling).toBe(chart)
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        expect(screen.getByText(/^Y: 4,13$/)).toBeInTheDocument()
        fireEvent.keyDown(chart, {key: 'ArrowLeft'})
        expect(screen.getByText(/^Y: 1$/)).toBeInTheDocument()
    })
    it('поддерживает переходы по десять точек, к краям и сброс вертикального масштаба', () => {
        render(
            <TrendChart
                series={[
                    {
                        key: 'one',
                        label: 'Параметр',
                        points: Array.from({length: 15}, (_, index) => ({
                            runId: index + 1,
                            time: (index + 1) * 1000,
                            index,
                            value: index + 1,
                        })),
                    },
                ]}
            />,
        )
        const chart = screen.getByRole('button', {name: 'График трендов по времени'})
        const external = document.createElement('button')
        external.setAttribute('role', 'treeitem')
        document.body.append(external)
        external.focus()
        fireEvent.keyDown(external, {key: 'ArrowRight', ctrlKey: true})
        expect(screen.getByText(/^Y: —$/)).toBeInTheDocument()
        external.remove()
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        fireEvent.keyDown(document.body, {key: 'ArrowRight', ctrlKey: true})
        expect(screen.getByText(/^Y: 11$/)).toBeInTheDocument()
        fireEvent.keyDown(chart, {key: 'End'})
        expect(screen.getByText(/^Y: 15$/)).toBeInTheDocument()
        fireEvent.keyDown(chart, {key: 'ArrowLeft', ctrlKey: true})
        expect(screen.getByText(/^Y: 5$/)).toBeInTheDocument()
        fireEvent.keyDown(chart, {key: 'Home'})
        expect(screen.getByText(/^Y: 1$/)).toBeInTheDocument()
        fireEvent.keyDown(chart, {key: 'ArrowUp'})
        expect(setOption.mock.lastCall?.[0].yAxis[0]?.max?.({min: 0, max: 10})).toBe(5)
        dispatchAction.mockClear()
        fireEvent.keyDown(document.body, {key: 'Escape', shiftKey: true})
        expect(setOption.mock.lastCall?.[0].yAxis[0]?.max).toBeUndefined()
        expect(dispatchAction).not.toHaveBeenCalled()
    })
    it('выбирает ряд по любой ячейке и переключает ряды с модификаторами', () => {
        render(
            <TrendChart
                series={[
                    {
                        key: 'one',
                        label: 'Первый',
                        points: [{runId: 1, time: 1000, index: 0, value: 1}],
                    },
                    {
                        key: 'two',
                        label: 'Второй',
                        points: [{runId: 1, time: 1000, index: 0, value: 2}],
                    },
                ]}
            />,
        )
        const second = screen.getByRole('row', {name: /^Второй 2/})
        fireEvent.click(within(second).getAllByRole('cell')[2]!)
        expect(screen.getByRole('row', {name: /^Второй 2/})).toHaveAttribute(
            'data-state',
            'selected',
        )
        fireEvent.keyDown(document.body, {key: 'ArrowUp', ctrlKey: true})
        expect(screen.getByRole('row', {name: /^Первый \(по СКЗ\) 1/})).toHaveAttribute(
            'data-state',
            'selected',
        )
        fireEvent.keyDown(document.body, {key: 'ArrowDown', ctrlKey: true})
        expect(screen.getByRole('row', {name: /^Второй 2/})).toHaveAttribute(
            'data-state',
            'selected',
        )
        fireEvent.keyDown(document.body, {
            key: 'ArrowUp',
            ctrlKey: true,
            shiftKey: true,
        })
        expect(screen.getByRole('row', {name: /^Первый \(по СКЗ\) 1/})).toHaveAttribute(
            'data-state',
            'selected',
        )
        fireEvent.keyDown(screen.getByRole('button', {name: 'График трендов по времени'}), {
            key: 'ArrowDown',
            ctrlKey: true,
            shiftKey: true,
        })
        expect(screen.getByRole('row', {name: /^Второй 2/})).toHaveAttribute(
            'data-state',
            'selected',
        )
        fireEvent.keyDown(screen.getByRole('button', {name: 'Второй'}), {
            key: 'ArrowUp',
            ctrlKey: true,
            shiftKey: true,
        })
        expect(screen.getByRole('row', {name: /^Первый \(по СКЗ\) 1/})).toHaveAttribute(
            'data-state',
            'selected',
        )
        expect(screen.getByRole('columnheader', {name: 'Название'}).closest('thead')).toHaveClass(
            'sticky',
        )
        expect(
            screen.getByLabelText('Легенда').querySelector('[data-slot="scroll-area-viewport"]'),
        ).toBeInTheDocument()
    })
    it('показывает подпись оси и линии маркера в цвете выбранного ряда', () => {
        render(
            <TrendChart
                series={[
                    {
                        key: 'one',
                        label: 'Первый',
                        points: [{runId: 1, time: 1000, index: 0, value: 1}],
                    },
                    {
                        key: 'two',
                        label: 'Второй',
                        unit: 'мм/с',
                        points: [{runId: 1, time: 1000, index: 0, value: 2}],
                    },
                ]}
            />,
        )
        const chart = screen.getByRole('button', {name: 'График трендов по времени'})
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        fireEvent.click(screen.getByRole('button', {name: 'Второй'}))
        expect(within(chart).getByText('мм/с')).toHaveStyle({color: '#a23917'})
        expect(within(chart).queryByText('Второй')).not.toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', {name: 'Второй (по СКЗ)'}))
        expect(within(chart).getByText('мм/с')).toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', {name: 'Первый'}))
        expect(within(chart).queryByText('мм/с')).not.toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', {name: 'Второй'}))
        expect(chart.querySelectorAll('svg line')).toHaveLength(2)
        for (const line of chart.querySelectorAll('svg line'))
            expect(line).toHaveAttribute('stroke', '#a23917')
        const row = screen.getByRole('row', {name: /^Второй 2/})
        const smooth = screen.getByRole('button', {name: 'Второй (по СКЗ)'})
        expect(smooth.querySelector('span')).toHaveStyle({backgroundColor: '#a23917'})
        const plotted = setOption.mock.lastCall?.[0].series
        expect(plotted?.[2]?.itemStyle.color).toBe(plotted?.[3]?.itemStyle.color)
        expect(plotted?.[2]?.lineStyle.type).toBe('solid')
        expect(plotted?.[3]?.lineStyle.type).toBe('dashed')
        expect(row).toHaveClass('data-[state=selected]:bg-blue-20')
        expect(screen.getByRole('button', {name: 'Второй'})).toHaveClass('hover:bg-transparent')
    })
    it('скрывает линии по СКЗ и переносит маркер на исходный ряд', () => {
        const series = [
            {
                key: 'one',
                label: 'Первый',
                points: [{runId: 1, time: 1000, index: 0, value: 1}],
            },
            {
                key: 'two',
                label: 'Второй',
                points: [
                    {runId: 1, time: 1000, index: 0, value: 2},
                    {runId: 2, time: 2000, index: 1, value: 4},
                ],
            },
        ]
        const {rerender} = render(<TrendChart series={series} />)
        fireEvent.click(screen.getByRole('button', {name: 'Второй (по СКЗ)'}))
        const chart = screen.getByRole('button', {name: 'График трендов по времени'})
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        fireEvent.keyDown(chart, {key: 'Enter'})
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        expect(chart.querySelector('line[stroke-dasharray]')).toBeInTheDocument()
        rerender(<TrendChart series={series} showSmoothed={false} />)
        expect(screen.getByText(/^Y: 4$/)).toBeInTheDocument()
        expect(chart.querySelector('line[stroke-dasharray]')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: /по СКЗ/})).not.toBeInTheDocument()
        expect(screen.getByRole('row', {name: /^Второй 4 4/})).toHaveAttribute(
            'data-state',
            'selected',
        )
        expect(setOption.mock.lastCall?.[0].series).toHaveLength(2)
        expect(
            setOption.mock.lastCall?.[0].series.every((line) => line.lineStyle.type === 'solid'),
        ).toBe(true)
        rerender(<TrendChart series={series} showSmoothed />)
        expect(screen.getByRole('button', {name: 'Второй (по СКЗ)'})).toBeInTheDocument()
        expect(setOption.mock.lastCall?.[0].series).toHaveLength(4)
        expect(screen.getByRole('button', {name: 'Второй'})).toHaveAttribute('aria-pressed', 'true')
        expect(chart.querySelector('line[stroke-dasharray]')).not.toBeInTheDocument()
    })

    it('ставит маркер щелчком на ближайшую по времени видимую точку активного ряда', () => {
        convertToPixel.mockImplementation((_finder, [time, value]) => [
            time === 1000 ? 40 : time === 2000 ? 400 : 650,
            value === 8 ? 15.999999 : value === 6 ? 130 : 80,
        ])
        try {
            render(
                <TrendChart
                    series={[
                        {
                            key: 'one',
                            label: 'Параметр',
                            points: [
                                {runId: 1, time: 1000, index: 0, value: 1},
                                {runId: 2, time: 2000, index: 1, value: 4},
                                {runId: 2, time: 2000, index: 1, value: 6},
                                {runId: 3, time: 3000, index: 2, value: 8},
                            ],
                        },
                    ]}
                />,
            )
            const chart = screen.getByRole('button', {name: 'График трендов по времени'})
            vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({
                left: 10,
                top: 20,
                width: 720,
                height: 268,
            } as DOMRect)
            dispatchAction.mockClear()
            const click = (clientX: number, clientY: number) => {
                const pointer = {pointerId: 1, button: 0, clientX, clientY}
                fireEvent.pointerDown(chart, pointer)
                fireEvent.pointerUp(chart, pointer)
            }
            click(95, 150)
            expect(screen.getByText(/^Y: 6$/)).toBeInTheDocument()
            click(655, 230)
            expect(screen.getByText(/^Y: 8$/)).toBeInTheDocument()
            expect(chart.querySelectorAll('svg line')).toHaveLength(2)
            expect(dispatchAction).not.toHaveBeenCalled()
        } finally {
            convertToPixel.mockImplementation(() => [100, 80])
        }
    })
    it('начинает перемещение с видимой точки после выделения участка', () => {
        render(
            <TrendChart
                series={[
                    {
                        key: 'one',
                        label: 'Параметр',
                        points: [
                            {runId: 1, time: 1000, index: 0, value: 1},
                            {runId: 2, time: 2000, index: 1, value: 4},
                            {runId: 3, time: 3000, index: 2, value: 8},
                        ],
                    },
                ]}
            />,
        )
        const chart = screen.getByRole('button', {name: 'График трендов по времени'})
        vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({left: 0, width: 720} as DOMRect)
        fireEvent.pointerDown(chart, {pointerId: 1, button: 0, clientX: 380})
        fireEvent.pointerUp(chart, {pointerId: 1, button: 0, clientX: 700})
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        expect(screen.getByText(/^Y: 4$/)).toBeInTheDocument()
        expect(chart.querySelectorAll('svg line')).toHaveLength(2)
    })
    it('увеличивает выделенный мышью участок и сбрасывает его по Escape', () => {
        render(
            <TrendChart
                series={[
                    {
                        key: 'one',
                        label: 'Параметр',
                        points: [
                            {runId: 1, time: 1000, index: 0, value: 1},
                            {runId: 2, time: 2000, index: 1, value: 4},
                            {runId: 3, time: 3000, index: 2, value: 8},
                        ],
                    },
                ]}
            />,
        )
        const chart = screen.getByRole('button', {name: 'График трендов по времени'})
        vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({left: 0, width: 720} as DOMRect)
        fireEvent.pointerDown(chart, {pointerId: 1, button: 0, clientX: 100})
        fireEvent.pointerUp(chart, {pointerId: 1, button: 0, clientX: 400})
        expect(dispatchAction).toHaveBeenLastCalledWith(
            expect.objectContaining({
                type: 'dataZoom',
                start: expect.any(Number),
                end: expect.any(Number),
            }),
        )
        expect(dispatchAction.mock.lastCall?.[0]).not.toEqual(
            expect.objectContaining({start: 0, end: 100}),
        )
        const row = screen.getByRole('row', {name: /Параметр 4 4/})
        expect(
            within(row)
                .getAllByRole('cell')
                .map((cell) => cell.textContent),
        ).toEqual(['Параметр', '4', '4', '4', '0'])
        const firstRange = dispatchAction.mock.lastCall?.[0] as {start: number; end: number}
        fireEvent.pointerDown(chart, {pointerId: 1, button: 0, clientX: 150})
        fireEvent.pointerUp(chart, {pointerId: 1, button: 0, clientX: 600})
        const nestedRange = dispatchAction.mock.lastCall?.[0] as {start: number; end: number}
        expect(nestedRange.start).toBeGreaterThan(firstRange.start)
        expect(nestedRange.end).toBeLessThan(firstRange.end)
        const input = document.createElement('input')
        document.body.append(input)
        fireEvent.keyDown(input, {key: 'Escape'})
        expect(dispatchAction.mock.lastCall?.[0]).toEqual(expect.objectContaining(nestedRange))
        input.remove()
        fireEvent.keyDown(document.body, {key: 'Escape'})
        expect(dispatchAction).toHaveBeenLastCalledWith({type: 'dataZoom', start: 0, end: 100})
        expect(
            within(row)
                .getAllByRole('cell')
                .map((cell) => cell.textContent),
        ).toEqual(['Параметр', '1', '8', '4,33', '3,51'])
    })
    it('фиксирует границы Enter и показывает статистику выбранного интервала', () => {
        render(
            <TrendChart
                series={[
                    {
                        key: 'one',
                        label: 'Параметр',
                        points: [
                            {runId: 1, time: 1000, index: 0, value: 1},
                            {runId: 2, time: 2000, index: 1, value: 4},
                            {runId: 3, time: 3000, index: 2, value: 8},
                            {runId: 4, time: 4000, index: 3, value: 16},
                        ],
                    },
                ]}
            />,
        )
        const chart = screen.getByRole('button', {name: 'График трендов по времени'})
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        fireEvent.keyDown(chart, {key: 'Enter'})
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        const row = screen.getByRole('row', {name: /Параметр 4 8/})
        expect(
            within(row)
                .getAllByRole('cell')
                .map((cell) => cell.textContent),
        ).toEqual(['Параметр', '4', '8', '6', '2,83'])
        fireEvent.keyDown(chart, {key: 'Enter'})
        expect(dispatchAction).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'dataZoom',
                start: expect.any(Number),
                end: expect.any(Number),
            }),
        )
        expect(
            within(row)
                .getAllByRole('cell')
                .map((cell) => cell.textContent),
        ).toEqual(['Параметр', '4', '8', '6', '2,83'])
    })
    it('перемещается стрелками между точками выбранного ряда', () => {
        render(
            <TrendChart
                series={[
                    {
                        key: 'one',
                        label: 'Параметр',
                        points: [
                            {runId: 1, time: 1000, index: 0, value: 1},
                            {runId: 2, time: 2000, index: 1, value: 2},
                        ],
                    },
                    {
                        key: 'two',
                        label: 'Второй параметр',
                        points: [{runId: 3, time: 3000, index: 0, value: 3}],
                    },
                ]}
            />,
        )
        expect(screen.getByRole('columnheader', {name: 'Минимум'})).toBeInTheDocument()
        expect(screen.getByRole('columnheader', {name: 'Отклонение'})).toBeInTheDocument()
        const firstRow = screen.getByRole('row', {name: /Параметр 1 2/})
        const cells = within(firstRow).getAllByRole('cell')
        expect(cells.map((cell) => cell.textContent)).toEqual(['Параметр', '1', '2', '1,5', '0,71'])
        act(() => handlers.datazoom?.())
        expect(
            within(firstRow)
                .getAllByRole('cell')
                .map((cell) => cell.textContent),
        ).toEqual(['Параметр', '1', '1', '1', '0'])
        const axis = setOption.mock.lastCall?.[0].xAxis
        expect(axis?.axisTick?.show).toBe(true)
        expect(axis?.axisLabel?.formatter(1000)).toContain('\n')
        expect(
            screen.queryByRole('button', {name: 'Увеличить масштаб по вертикали'}),
        ).not.toBeInTheDocument()
        const chart = screen.getByRole('button', {name: 'График трендов по времени'})
        fireEvent.keyDown(chart, {key: 'Escape'})
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        expect(screen.getByText(/^Y: 1$/)).toBeInTheDocument()
        fireEvent.keyDown(chart, {key: 'ArrowRight'})
        expect(screen.getByText(/^Y: 2$/)).toBeInTheDocument()
        fireEvent.keyDown(chart, {key: 'ArrowUp'})
        expect(screen.getByText(/^Y: 2$/)).toBeInTheDocument()
        expect(setOption.mock.lastCall?.[0].yAxis[0]?.max?.({min: 0, max: 10})).toBe(5)
        const legendButton = within(firstRow).getByRole('button', {name: 'Параметр'})
        fireEvent.keyDown(legendButton, {key: 'ArrowDown'})
        expect(screen.getByText(/^Y: 2$/)).toBeInTheDocument()
        expect(setOption.mock.lastCall?.[0].yAxis[0]?.max).toBeUndefined()
        expect(
            within(firstRow)
                .getAllByRole('cell')
                .map((cell) => cell.textContent),
        ).toEqual(['Параметр', '2', '2', '2', '0'])
        expect(chart.querySelectorAll('svg line')).toHaveLength(2)
    })
})

it('при одинаковом времени сохраняет диагноз при смене линии и ограничивает статистику по ID', () => {
    const points = [12, 15, 21].map((runId, index) => ({runId, index, time: 1000, value: runId}))
    render(<TrendChart series={[{key: 'a', label: 'Ряд', points}]} />)
    const chart = screen.getByRole('button', {name: 'График трендов по времени'})
    fireEvent.keyDown(chart, {key: 'Home'})
    fireEvent.keyDown(chart, {key: 'ArrowRight'})
    fireEvent.keyDown(chart, {key: 'ArrowDown', ctrlKey: true})
    expect(screen.getByLabelText('Выбранная точка')).toHaveTextContent('Диагноз №15')
    expect(screen.getByRole('row', {name: /^Ряд 15 21/})).toBeInTheDocument()
    fireEvent.keyDown(chart, {key: 'Enter'})
    expect(screen.getByRole('row', {name: /^Ряд 15 15/})).toBeInTheDocument()
})

it('после увеличения при смене ряда выбирает видимый диагноз или убирает маркер', () => {
    const line = (key: string, times: number[]) => ({
        key,
        label: key,
        points: times.map((time) => ({runId: time, index: time, time: time * 1000, value: time})),
    })
    render(
        <TrendChart
            showSmoothed={false}
            series={[line('A', [10, 20]), line('B', [12, 21]), line('C', [22, 30])]}
        />,
    )
    const chart = screen.getByRole('button', {name: 'График трендов по времени'})
    vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({left: 0, width: 720} as DOMRect)
    fireEvent.pointerDown(chart, {pointerId: 1, button: 0, clientX: 72})
    fireEvent.pointerUp(chart, {pointerId: 1, button: 0, clientX: 392})
    fireEvent.keyDown(chart, {key: 'End'})
    expect(screen.getByLabelText('Выбранная точка')).toHaveTextContent('Диагноз №20')
    fireEvent.keyDown(chart, {key: 'ArrowDown', ctrlKey: true})
    expect(screen.getByLabelText('Выбранная точка')).toHaveTextContent('Диагноз №12')
    expect(screen.getByRole('row', {name: /^B 12 12/})).toBeInTheDocument()
    fireEvent.keyDown(chart, {key: 'ArrowDown', ctrlKey: true})
    expect(screen.getByLabelText('Выбранная точка')).not.toHaveTextContent('Диагноз №')
})

it('сохраняет позицию второго значения одного диагноза при переходе на СКЗ', () => {
    const points = [3, 9].map((value) => ({runId: 21, index: 0, time: 1000, value}))
    render(<TrendChart series={[{key: 'a', label: 'Ряд', points}]} />)
    const chart = screen.getByRole('button', {name: 'График трендов по времени'})
    fireEvent.keyDown(chart, {key: 'End'})
    fireEvent.keyDown(chart, {key: 'ArrowDown', ctrlKey: true})
    expect(screen.getByText('Y: 9')).toBeInTheDocument()
})

it.each(['Ряд', 'Ряд (линейная)', 'Ряд (по СКЗ)'])(
    'после выключения прогноза возвращает маркер к последнему видимому измерению, %s',
    (name) => {
        const points = [10, 20, 30].map((value, index) => ({
            runId: value,
            index,
            time: value * 1000,
            value,
        }))
        const series = [{key: 'a', label: 'Ряд', points}]
        const forecasts = new Map([
            ['a', {model: 'линейная', points: [points[2]!, {time: 60000, value: 60}]}],
        ])
        const view = render(<TrendChart series={series} forecasts={forecasts} showSmoothed />)
        fireEvent.click(screen.getByRole('button', {name}))
        const chart = screen.getByRole('button', {name: 'График трендов по времени'})
        vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({left: 0, width: 720} as DOMRect)
        fireEvent.pointerDown(chart, {pointerId: 1, button: 0, clientX: 72})
        fireEvent.pointerUp(chart, {pointerId: 1, button: 0, clientX: 450})
        fireEvent.keyDown(chart, {key: 'End'})
        expect(screen.getByLabelText('Выбранная точка')).toHaveTextContent('Диагноз №30')
        view.rerender(<TrendChart series={series} showSmoothed />)
        expect(screen.getByLabelText('Выбранная точка')).toHaveTextContent('Диагноз №20')
        expect(screen.getByRole('row', {name: /^Ряд 20 20/})).toBeInTheDocument()
    },
)
