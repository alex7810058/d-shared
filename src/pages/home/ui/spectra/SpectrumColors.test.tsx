import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen, within} from '@testing-library/react'
import {useState} from 'react'
import {afterEach, expect, test, vi} from 'vitest'

import {defaultAppearance, saveApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import type {SpectraEntry} from '@/features/measurement-selection'

import {SpectrumChart} from './SpectrumChart'
import {SpectrumHeading} from './SpectrumHeading'
import {SpectrumSectionChart} from './SpectrumSectionChart'
import {SpectrumView} from './SpectrumView'

const setOption = vi.hoisted(() => vi.fn<(option: unknown) => void>())
vi.mock('echarts/core', async (original) => ({
    ...(await original<typeof import('echarts/core')>()),
    use: vi.fn<() => void>(),
    init: () => ({
        setOption,
        resize: vi.fn<() => void>(),
        dispose: vi.fn<() => void>(),
        on: vi.fn<() => void>(),
        getZr: () => ({
            on: vi.fn<() => void>(),
            off: vi.fn<() => void>(),
            add: vi.fn<() => void>(),
        }),
        getHeight: () => 320,
        getWidth: () => 640,
        containPixel: () => true,
        convertToPixel: (_axis: unknown, value: number) => value,
        convertFromPixel: (_axis: unknown, value: number) => value,
    }),
    getInstanceByDom: () => ({
        setOption,
        getHeight: () => 320,
        convertFromPixel: (_axis: unknown, value: number) => value,
    }),
}))
vi.mock('../../hooks/useSpectrumSeries', () => {
    const data = {axisUnit: 'Hz', origin: 0, step: 1, amplitudes: new Float32Array([1, 2, 3])}
    return {
        useSpectrumSeries: () => ({data, isPending: false}),
        useSpectrumOverviewSeries: (entries: SpectraEntry[]) =>
            entries.map(() => ({data, isPending: false})),
    }
})
vi.mock('./SpectrumOverviewPlot', () => ({SpectrumOverviewPlot: () => null}))

afterEach(() => {
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
    setOption.mockClear()
})

const entries: SpectraEntry[] = Array.from({length: 9}, (_, index) => ({
    key: String(index),
    uid: 1,
    aggregateName: `Агрегат ${index}`,
    period: {source: 'archive', ts: '2026-01-01T10:00:00Z', objectIdKnown: false, objectId: null},
    source: 'archive',
    recordKind: 'vector',
    recordId: index,
    pointNo: 1,
    sourcePointNo: 1,
    direction: 2,
    devType: 7,
    acsType: 1,
    acsMode: 1,
    units: 2,
    scale: 0,
    upperFreq: 1000,
    lowHigh: 0,
    sourceComment: '',
    value: null,
}))

test('применяет сохранённый фон к графику и заливке, шрифт и цвета — к меткам', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    useSessionStore.getState().setSession({
        user: {id: 456, login: 'operator', name: 'Оператор'},
        token: 'test-token',
    })
    saveApplicationSettings(456, {
        appearance: {
            ...defaultAppearance,
            spectrumBackground: '#cdeeff',
            activeLabelBackground: '#faeeaa',
            activeLabelText: '#114466',
            inactiveLabelBackground: '#aabbcc',
            inactiveLabelText: '#223355',
            fontSize: 12,
            bold: true,
            italic: true,
            underline: true,
        },
    })
    render(
        <SpectrumChart
            series={{axisUnit: 'Hz', origin: 0, step: 1, amplitudes: new Float32Array([1, 2, 3])}}
            recordName="спектра"
            isSignal={false}
            fillPanel={false}
            fill="Заливка фоном"
            amplitudeLabel="Амплитуда"
        />,
    )
    expect(setOption).toHaveBeenCalledWith(
        expect.objectContaining({
            backgroundColor: '#cdeeff',
            xAxis: expect.objectContaining({
                axisLabel: expect.objectContaining({
                    fontSize: 16,
                    fontWeight: 'bold',
                    fontStyle: 'italic',
                }),
            }),
            series: expect.arrayContaining([
                expect.objectContaining({areaStyle: expect.objectContaining({color: '#cdeeff'})}),
            ]),
        }),
    )
    const active = screen.getByLabelText('Левый маркер спектра')
    expect(active).toHaveStyle('background-color: #faeeaa; color: #114466')
    expect(active.style.fontSize).toBe('12pt')
    expect(active.style.fontWeight).toBe('bold')
    expect(within(active).getByText('Левый маркер')).toHaveStyle(
        'background-color: #aabbcc; color: #223355; font-weight: 700',
    )
    expect(active.style.textDecoration).toBe('underline')
    expect(screen.getByLabelText('Правый маркер спектра')).toHaveStyle(
        'background-color: #aabbcc; color: #223355',
    )
    render(
        <SpectrumChart
            series={{axisUnit: 'ms', origin: 0, step: 1, amplitudes: new Float32Array([1, 2, 3])}}
            recordName="сигнала"
            isSignal
            fillPanel={false}
            fill="Заливка фоном"
            amplitudeLabel="Амплитуда"
        />,
    )
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveStyle(
        'background-color: #faeeaa; color: #114466',
    )
    render(<SpectrumHeading entry={entries[0]!} />)
    expect(screen.getByText(/Опора 1/)).toHaveStyle('background-color: #cdeeff')
    render(
        <SpectrumSectionChart
            amplitudeLabel="Амплитуда"
            frequency={1}
            curves={[
                {
                    key: 'one',
                    label: 'Опора 1',
                    color: '#123456',
                    pointNo: 1,
                    step: 1,
                    data: [[1, 2]],
                },
            ]}
        />,
    )
    expect(setOption.mock.lastCall?.[0]).toMatchObject({
        backgroundColor: '#cdeeff',
        xAxis: {axisLabel: {fontSize: 11}},
        yAxis: {axisLabel: {fontSize: 11}},
    })
})

test('цвет верхнего спектра соответствует легенде при выборе и смене заливки', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    function Workspace() {
        const [key, setKey] = useState('0')
        const [reversed, setReversed] = useState(false)
        const orderedEntries = reversed ? [...entries].reverse() : entries
        const [fill, setFill] = useState<'Без заливки' | 'Заливка цветом' | 'Заливка фоном'>(
            'Без заливки',
        )
        return (
            <>
                <button onClick={() => setReversed(true)}>поменять порядок</button>
                <button onClick={() => setFill('Заливка цветом')}>цветом</button>
                <button onClick={() => setFill('Заливка фоном')}>фоном</button>
                <SpectrumView
                    display={{view: '2D', fill}}
                    entry={entries.find((entry) => entry.key === key)}
                    entries={orderedEntries}
                    onSelectEntry={setKey}
                    onToggleLegend={() => {}}
                    onRecordMissing={() => {}}
                    legendId="legend"
                    legendOpen
                    onUnitsAvailabilityChange={() => {}}
                />
            </>
        )
    }
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Workspace />
        </QueryClientProvider>,
    )
    const legend = within(screen.getByRole('list', {name: 'Кривые выбранных спектров'}))
    const rows = legend.getAllByRole('button')
    function check(index: number, fill: 'none' | 'color' | 'background') {
        fireEvent.click(rows[index]!)
        const color = (rows[index]!.querySelector('span') as HTMLElement).style.borderColor
        const options = setOption.mock.calls.map(
            ([option]) =>
                option as {
                    series?: {
                        lineStyle?: {color?: string}
                        areaStyle?: {color?: string; opacity?: number}
                    }[]
                },
        )
        const line = options
            .flatMap((option) => option.series ?? [])
            .filter((series) => series.lineStyle?.color)
            .at(-1)!
        const normalized = document.createElement('span')
        normalized.style.color = line.lineStyle!.color!
        expect(normalized.style.color).toBe(color)
        const area = options
            .flatMap((option) => option.series ?? [])
            .filter((series) => series.areaStyle)
            .at(-1)!.areaStyle!
        expect(area.opacity).toBe(fill === 'none' ? 0 : 1)
        normalized.style.color = area.color!
        expect(normalized.style.color).toBe(fill === 'background' ? 'rgb(255, 255, 255)' : color)
    }
    check(1, 'none')
    fireEvent.click(screen.getByRole('button', {name: 'цветом'}))
    check(2, 'color')
    check(8, 'color')
    fireEvent.click(screen.getByRole('button', {name: 'поменять порядок'}))
    const first = legend.getAllByRole('button')[0]!
    const expectedColor = (first.querySelector('span') as HTMLElement).style.borderColor
    const lastLine = setOption.mock.calls
        .map(([option]) => option as {series?: {lineStyle?: {color?: string}}[]})
        .flatMap((option) => option.series ?? [])
        .filter((series) => series.lineStyle?.color)
        .at(-1)!
    const actualColor = document.createElement('span')
    actualColor.style.color = lastLine.lineStyle!.color!
    expect(actualColor.style.color).toBe(expectedColor)
    fireEvent.click(screen.getByRole('button', {name: 'фоном'}))
    check(1, 'background')
})

test('заголовок следует за выбранной записью разных агрегатов и работает со старым API', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const selected = [
        {
            ...entries[0]!,
            aggregateName: 'Старое имя',
            pointNo: 2,
            aggregateContext: {
                status: 'resolved' as const,
                uid: 10,
                unitId: 'A-10',
                name: 'Насос',
                placementId: 5,
                placementName: 'Цех А',
            },
        },
        {
            ...entries[1]!,
            uid: 11,
            aggregateName: 'Вентилятор',
            pointNo: 3,
            aggregateContext: {
                status: 'resolved' as const,
                uid: 11,
                unitId: 'B-11',
                name: 'Вентилятор',
                placementId: 6,
                placementName: 'Цех Б',
            },
        },
        {...entries[2]!, uid: 12, aggregateName: 'Архивный агрегат', pointNo: 4},
        {
            ...entries[3]!,
            uid: 13,
            aggregateName: 'Неизвестный агрегат',
            pointNo: 5,
            source: 'savedMeasurements' as const,
            period: {
                source: 'savedMeasurements' as const,
                ts: '2026-01-01T10:00:00Z',
                unitId: 'S-13',
                objectIdKnown: false as const,
                objectId: null,
                acsTypes: [1],
            },
            rotationFrequencyHz: 25,
        },
    ]
    function Workspace() {
        const [key, setKey] = useState('0')
        return (
            <SpectrumView
                display={{view: '2D', fill: 'Без заливки'}}
                entry={selected.find((entry) => entry.key === key)}
                entries={selected}
                onSelectEntry={setKey}
                onToggleLegend={() => {}}
                onRecordMissing={() => {}}
                legendId="legend"
                legendOpen
                onUnitsAvailabilityChange={() => {}}
            />
        )
    }
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Workspace />
        </QueryClientProvider>,
    )
    const figure = () => screen.getByRole('figure', {name: /График спектра\./})
    const caption = () => figure().querySelector('figcaption')!
    expect(caption()).toHaveTextContent('Спектр')
    expect(caption()).toHaveTextContent('Опора 2')
    expect(caption()).not.toHaveTextContent(/A-10|Насос|Цех А/)
    expect(figure()).toHaveAccessibleName(/Насос.*Цех А.*01\.01\.2026/)
    const buttons = within(
        screen.getByRole('list', {name: 'Кривые выбранных спектров'}),
    ).getAllByRole('button')
    fireEvent.click(buttons[1]!)
    expect(figure()).toHaveAccessibleName(/B-11/)
    expect(figure()).toHaveAccessibleName(/Цех Б/)
    expect(caption()).not.toHaveTextContent('Насос')
    fireEvent.click(buttons[2]!)
    expect(figure()).toHaveAccessibleName(/Архивный агрегат/)
    expect(figure()).not.toHaveAccessibleName(/Цех Б/)
    fireEvent.click(buttons[3]!)
    expect(figure()).toHaveAccessibleName(/S-13/)
    expect(caption()).toHaveTextContent('F₀ 25 Гц')
    expect(caption()).not.toHaveTextContent('Неизвестный агрегат')
    expect(screen.getByRole('figure', {name: /График спектра\./})).not.toHaveAccessibleName(
        /Неизвестный агрегат/,
    )
})
