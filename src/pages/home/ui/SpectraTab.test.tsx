import {createHash} from 'node:crypto'

import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useState} from 'react'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import type {SpectraEntry} from '@/features/measurement-selection'
import {apiIfaces} from '@/shared/api/api-ifaces'
import {apiMethods} from '@/shared/api/api-methods'
import {queryKeys} from '@/shared/api/query-keys'

import {useMeasurementPreferences} from '../hooks/useMeasurementPreferences'
import {SpectraTab} from './SpectraTab'

vi.hoisted(() => {
    vi.stubEnv('TZ', 'Europe/Moscow')
})

const {request, getUnitList} = vi.hoisted(() => ({
    request:
        vi.fn<
            (
                command: {method: string; data: Record<string, unknown>},
                parse: (data: unknown) => unknown,
            ) => Promise<unknown>
        >(),
    getUnitList: vi.fn<() => Promise<unknown[]>>(),
}))
vi.mock('@/shared/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/shared/api')>()),
    diezApi: {request, setToken: vi.fn<() => void>()},
    getUnitList,
}))

const setOverviewOption = vi.hoisted(() => vi.fn<(option: unknown) => void>())
const convertOverviewAmplitudeFromPixel = vi.hoisted(() => vi.fn<(pixel: number) => number>())
const onOverviewClick = vi.hoisted(() =>
    vi.fn<(event: string, callback: (point: {offsetX: number; offsetY: number}) => void) => void>(),
)
const setChartOption = vi.hoisted(() => vi.fn<(option: unknown) => void>())
const dispatchChartAction = vi.hoisted(() => vi.fn<(action: unknown) => void>())
const disposeChart = vi.hoisted(() => vi.fn<() => void>())
const convertSignalOverviewAmplitudeFromPixel = vi.hoisted(() => vi.fn<(pixel: number) => number>())
const convertAmplitudeFromPixel = vi.hoisted(() => vi.fn<(pixel: number) => number>())
const convertAmplitudeToPixel = vi.hoisted(() => vi.fn<(amplitude: number) => number>())
const onChartEvent = vi.hoisted(() => vi.fn<(event: string, callback: () => void) => void>())
const containsChartPixel = vi.hoisted(() => vi.fn<() => boolean>(() => true))
const onChartClick = vi.hoisted(() =>
    vi.fn<(event: string, callback: (point: {offsetX: number; offsetY: number}) => void) => void>(),
)
const addChartGraphic = vi.hoisted(() => vi.fn<(graphic: unknown) => void>())
const addOverviewGraphic = vi.hoisted(() => vi.fn<(graphic: unknown) => void>())
const offChartClick = vi.hoisted(() => vi.fn<(event: string, callback: unknown) => void>())
vi.mock('echarts/core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('echarts/core')>()),
    use: vi.fn<() => void>(),
    getInstanceByDom: (element: HTMLElement) => ({
        dispatchAction: dispatchChartAction,
        setOption: setChartOption,
        getHeight: () => 320,
        convertFromPixel: ({yAxisIndex}: {yAxisIndex?: number}, pixel: number) =>
            yAxisIndex === 0
                ? element.closest('[aria-label="График выбранных сигналов"]')
                    ? convertSignalOverviewAmplitudeFromPixel(pixel)
                    : convertAmplitudeFromPixel(pixel)
                : pixel,
    }),
    init: (element: HTMLElement) =>
        element.closest('[aria-label="График выбранных спектров"]')
            ? {
                  setOption: setOverviewOption,
                  resize: vi.fn<() => void>(),
                  dispose: vi.fn<() => void>(),
                  containPixel: containsChartPixel,
                  getHeight: () => 320,
                  getWidth: () => 640,
                  convertFromPixel: ({yAxisIndex}: {yAxisIndex?: number}, point: number) =>
                      yAxisIndex === 0 ? convertOverviewAmplitudeFromPixel(point) : point,
                  convertToPixel: ({yAxisIndex}: {yAxisIndex?: number}, value: number) =>
                      yAxisIndex === 0 ? 270 - value : value,
                  getZr: () => ({on: onOverviewClick, off: offChartClick, add: addOverviewGraphic}),
              }
            : {
                  setOption: setChartOption,
                  dispatchAction: dispatchChartAction,
                  resize: vi.fn<() => void>(),
                  dispose: disposeChart,
                  on: onChartEvent,
                  getZr: () => ({on: onChartClick, add: addChartGraphic, off: offChartClick}),
                  getHeight: () => 320,
                  getWidth: () => 640,
                  containPixel: containsChartPixel,
                  convertFromPixel: ({yAxisIndex}: {yAxisIndex?: number}, pixel: number) =>
                      yAxisIndex === 0 ? convertAmplitudeFromPixel(pixel) : pixel,
                  convertToPixel: ({yAxisIndex}: {yAxisIndex?: number}, value: number) =>
                      yAxisIndex === 0 ? convertAmplitudeToPixel(value) : value,
              },
}))

afterEach(() => {
    if (useSessionStore.getState().sessionId) useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
    setOverviewOption.mockClear()
    convertOverviewAmplitudeFromPixel.mockReset()
    onOverviewClick.mockClear()
    setChartOption.mockClear()
    dispatchChartAction.mockClear()
    disposeChart.mockClear()
    convertSignalOverviewAmplitudeFromPixel.mockReset()
    convertAmplitudeFromPixel.mockReset()
    convertAmplitudeToPixel.mockReset().mockImplementation((amplitude) => 270 - amplitude)
    onChartEvent.mockClear()
    containsChartPixel.mockReset().mockReturnValue(true)
    onChartClick.mockClear()
    addChartGraphic.mockClear()
    addOverviewGraphic.mockClear()
    offChartClick.mockClear()
})

const newer = '2026-11-18T10:00:00.000000Z'
const older = '2026-11-17T10:00:00.000000Z'
const record = {
    source: 'archive',
    recordKind: 'vector',
    direction: 2,
    devType: 7,
    acsType: 1,
    acsMode: 1,
    units: 2,
    scale: 0,
    lowHigh: 0,
    sourceComment: 'Комментарий записи',
    value: null,
}

function setup(withUnitId = false, initialView = false) {
    const queryClient = new QueryClient()
    function Workspace({uid, show}: {uid: number; show: boolean}) {
        const [entries, setEntries] = useState<SpectraEntry[]>([])
        const preferencesState = useMeasurementPreferences(String(uid))
        return show ? (
            <SpectraTab
                key={uid}
                uid={uid}
                unitId={withUnitId ? (uid === 8 ? 'DV8' : 'DV9') : undefined}
                name={uid === 8 ? 'Насос' : 'Вентилятор'}
                entries={entries}
                setEntries={setEntries}
                preferencesState={preferencesState}
                initialView={initialView}
            />
        ) : null
    }
    const wrap = (uid: number, show = true) => (
        <QueryClientProvider client={queryClient}>
            <Workspace uid={uid} show={show} />
        </QueryClientProvider>
    )
    const view = render(wrap(8))
    return {
        queryClient,
        user: userEvent.setup(),
        switchAggregate: () => view.rerender(wrap(9)),
        reopenSelection: () => {
            view.rerender(wrap(8, false))
            view.rerender(wrap(8))
        },
    }
}

test('при переходе из схемы сразу показывает область графика', async () => {
    setup(false, true)
    expect(screen.getByRole('tab', {name: 'Просмотр спектров'})).toHaveAttribute(
        'aria-selected',
        'true',
    )
    expect(await screen.findByText('Добавьте спектр или сигнал в набор просмотра')).toBeVisible()
})

test('показывает меню удаления даты без включённого удаления', async () => {
    const {user} = setup()
    const dates = within(await screen.findByRole('list', {name: 'Даты измерений'}))
    const rows = await dates.findAllByRole('checkbox')
    fireEvent.contextMenu(rows[0]!)
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', {name: 'Да'})).toBeDisabled()
    expect(screen.queryByText('Даты измерений')).not.toBeInTheDocument()
})

test('показывает архивное время замера без сдвига и передаёт точный ключ записи', async () => {
    const ts = '2026-11-25T12:05:06.123456Z'
    const createdAt = '2026-11-25T09:07:14.003717Z'
    const measurementLabel = '25.11.2026 12:05:06.123456'
    request.mockImplementation(async ({method, data}, parse) => {
        const page = {...data, contractVersion: 1, hasMore: false}
        if (method === apiMethods.getAcousticPeriods) {
            return parse({
                ...page,
                periods: [{source: 'archive', ts, objectIdKnown: false, objectId: null, createdAt}],
            })
        }
        if (method === apiMethods.getAcousticRecords) {
            return parse({
                ...page,
                records: [
                    {
                        ...record,
                        recordId: 850,
                        pointNo: 1,
                        sourcePointNo: 1,
                        upperFreq: 1000,
                        createdAt,
                    },
                ],
            })
        }
        throw Error('Неожиданный запрос')
    })

    const {user} = setup()
    const dates = within(screen.getByRole('list', {name: 'Даты измерений'}))
    expect(await dates.findByRole('checkbox', {name: measurementLabel})).toBeChecked()
    const measured = within(screen.getByRole('list', {name: 'Измеренные данные'}))
    expect(
        await measured.findByRole('checkbox', {name: (name) => name.includes(measurementLabel)}),
    ).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            method: apiMethods.getAcousticRecords,
            data: expect.objectContaining({source: 'archive', ts}),
        }),
        expect.any(Function),
    )

    await user.dblClick(listRow('Измеренные данные', 0))
    const chosen = within(screen.getByRole('list', {name: 'Выбранные акустические данные'}))
    expect(
        chosen.getByRole('button', {name: (name) => name.includes(measurementLabel)}),
    ).toBeVisible()
})

test('переключает настройки просмотра и сохраняет их при возврате на вкладку', async () => {
    const {user} = setup()
    const view = screen.getByRole('tab', {name: 'Просмотр спектров'})
    await user.click(view)
    const toolbar = within(screen.getByRole('group', {name: 'Управление просмотром спектров'}))
    const choices = [
        ['Вид', '2D', 'Поднятый'],
        ['Заливка', 'Без заливки', 'Заливка фоном'],
    ] as const
    expect(toolbar.getByRole('combobox', {name: 'Размерность'})).toBeDisabled()
    expect(toolbar.getByRole('combobox', {name: 'Гармоники'})).toBeDisabled()
    for (const [label, initial, next] of choices) {
        const select = toolbar.getByRole('combobox', {name: label})
        expect(select).toHaveTextContent(initial)
        select.focus()
        await user.keyboard('{Enter}')
        await user.click(await screen.findByRole('option', {name: next}))
        expect(select).toHaveTextContent(next)
    }
    const peaks = toolbar.getByRole('button', {name: 'Анализ пиков'})
    const legend = toolbar.getByRole('button', {name: /легенду/i})
    const slice = toolbar.getByRole('button', {name: 'Сечение'})
    expect(peaks).toBeDisabled()
    expect(peaks).toHaveAttribute('aria-expanded', 'false')
    expect(legend).toBeDisabled()
    expect(slice).toBeDisabled()
    expect(slice).toHaveAttribute('aria-expanded', 'false')

    await user.click(screen.getByRole('tab', {name: 'Выбор спектра для просмотра'}))
    expect(screen.queryByRole('group', {name: 'Управление просмотром спектров'})).toBeNull()
    await user.click(view)
    for (const [label, , next] of choices) {
        expect(toolbar.getByRole('combobox', {name: label})).toHaveTextContent(next)
    }
    expect(peaks).toBeDisabled()
    expect(slice).toBeDisabled()
})

function checkboxes(name: string) {
    return within(screen.getByRole('list', {name})).queryAllByRole('checkbox')
}

test('переключает источник и очищает только показанный набор просмотра', async () => {
    const readArchive = request.getMockImplementation()!
    request.mockImplementation(async (command, parse) => {
        const {method, data} = command
        if (data.source !== 'savedMeasurements') return readArchive(command, parse)
        const page = {
            ...data,
            uid: null,
            contractVersion: 1,
            hasMore: false,
            databaseWritePerformed: false,
        }
        if (method === apiMethods.getAcousticPeriods) {
            return parse({
                ...page,
                ownership: 'byUnitId',
                periods: [
                    {
                        source: 'savedMeasurements',
                        ts: newer,
                        unitId: 'DV8',
                        objectIdKnown: false,
                        objectId: null,
                        acsTypes: [1],
                        recordCount: 1,
                    },
                ],
            })
        }
        expect(data).toEqual({
            source: 'savedMeasurements',
            unitId: 'DV8',
            ts: newer,
            acsType: 1,
            limit: 100,
            offset: 0,
        })
        return parse({
            ...page,
            objectIdKnown: false,
            objectId: null,
            records: [
                {
                    ...record,
                    source: 'savedMeasurements',
                    unitId: 'DV8',
                    recordId: 1,
                    pointNo: 7,
                    sourcePointNo: 7,
                    devType: 21,
                    sensorIndex: 2,
                    scale: null,
                    upperFreq: 1000,
                    sampleCount: 3200,
                    payloadSha256: 'A'.repeat(64),
                    filterFreq: null,
                },
            ],
        })
    })
    const {user} = setup(true)
    const source = screen.getByRole('combobox', {name: 'Источник измерений'})
    expect(source).toHaveTextContent('Сохранённые измерения')
    expect(
        await within(screen.getByRole('list', {name: 'Опоры'})).findByRole('button', {
            name: 'Опора 7',
        }),
    ).toBeInTheDocument()
    expect(countRows('Измеренные данные')).toBe(1)
    expect(listRow('Измеренные данные', 0)).toHaveTextContent(/датчик 2.*СТД-500.*шкала неизвестна/)
    const clear = screen.getByRole('button', {name: 'Убрать всё из просмотра'})
    expect(clear).toBeDisabled()
    await user.dblClick(listRow('Измеренные данные', 0))
    expect(clear).toBeEnabled()
    await user.click(screen.getByRole('combobox', {name: 'Источник измерений'}))
    await user.click(await screen.findByRole('option', {name: 'Архив'}))
    await waitFor(() => expect(countRows('Измеренные данные')).toBe(4))
    await waitFor(() =>
        expect(screen.getByRole('combobox', {name: 'Источник измерений'})).toHaveFocus(),
    )
    await user.dblClick(listRow('Измеренные данные', 0))
    await user.dblClick(listRow('Измеренные данные', 1))
    expect(countRows('Выбранные акустические данные')).toBe(2)
    const apiCalls = request.mock.calls.length
    await user.click(clear)
    expect(countRows('Выбранные акустические данные')).toBe(0)
    expect(countRows('Измеренные данные')).toBe(4)
    expect(request.mock.calls).toHaveLength(apiCalls)
    expect(clear).toBeDisabled()

    await user.click(source)
    await user.click(await screen.findByRole('option', {name: 'Сохранённые измерения'}))
    expect(countRows('Выбранные акустические данные')).toBe(1)
})

function listRow(name: string, index: number) {
    const row = within(screen.getByRole('list', {name})).getAllByRole('listitem')[index]!
    return within(row).getAllByRole('button')[0]!
}

async function openSavedSpectra() {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const bytes = Buffer.alloc(12)
    ;[0, 10, 4].forEach((value, index) => bytes.writeFloatLE(value, index * 4))
    const payloadSha256 = createHash('sha256').update(bytes).digest('hex')
    const step = 1000 / (4 * Math.PI)
    request.mockImplementation(async ({method, data}, parse) => {
        const page = {
            ...data,
            uid: null,
            contractVersion: 1,
            hasMore: false,
            databaseWritePerformed: false,
        }
        if (method === apiMethods.getAggregateFulcrums) {
            return parse({contractVersion: 1, uid: 8, fulcrums: [{number: 1, fulcrumId: 'f1'}]})
        }
        if (method === apiMethods.getList) {
            return parse([
                {
                    id: 8,
                    bearings: [
                        {
                            id: 'bearing',
                            name: 'ОП9',
                            fulcrum: 'f1',
                            kind: 'slide',
                            journal_pad_cnt: 9,
                        },
                        {
                            id: 'thrust-bearing',
                            name: 'УП3',
                            fulcrum: 'f1',
                            kind: 'slide',
                            thrust_pad_cnt: 3,
                        },
                    ],
                },
            ])
        }
        if (method === apiMethods.getAcousticPeriods) {
            return parse({
                ...page,
                ownership: 'byUnitId',
                periods: [
                    {
                        source: 'savedMeasurements',
                        ts: newer,
                        unitId: 'DV8',
                        objectIdKnown: false,
                        objectId: null,
                        acsTypes: [1],
                    },
                ],
            })
        }
        if (method === apiMethods.getAcousticRecords) {
            return parse({
                ...page,
                objectIdKnown: false,
                objectId: null,
                records: [1, 2, 3].map((id) => ({
                    ...record,
                    source: 'savedMeasurements',
                    unitId: 'DV8',
                    recordId: id,
                    pointNo: id,
                    sourcePointNo: id,
                    acsMode: 1,
                    units: 1,
                    scale: 0,
                    sampleCount: 3,
                    upperFreq: step * 2,
                    payloadSha256,
                    filterFreq: null,
                    rotationFrequencyHz: id === 3 ? null : id === 1 ? 10 : 20,
                })),
            })
        }
        if (method === apiMethods.getAcousticSeries) {
            return parse({
                ...page,
                recordKind: 'vector',
                acsType: 1,
                acsMode: 1,
                count: 3,
                totalSampleCount: 3,
                encoding: 'float32le-base64',
                payloadBase64: bytes.toString('base64'),
                payloadSha256,
                axis: {available: true, unit: 'Hz', origin: 0, step},
            })
        }
        throw Error('Неожиданный запрос')
    })
    const {user} = setup(true)
    const measured = within(await screen.findByRole('list', {name: 'Измеренные данные'}))
    await measured.findAllByRole('checkbox')
    expect(listRow('Измеренные данные', 0)).toHaveTextContent('F₀ 10 Гц')
    expect(listRow('Измеренные данные', 1)).toHaveTextContent('F₀ 20 Гц')
    expect(listRow('Измеренные данные', 2)).not.toHaveTextContent('F₀')
    fireEvent.click(listRow('Измеренные данные', 0))
    fireEvent.click(listRow('Измеренные данные', 1), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const unit = screen.getByRole('combobox', {name: 'Размерность'})
    await waitFor(() => expect(unit).toBeEnabled())
    const legend = screen.getByRole('list', {name: 'Кривые выбранных спектров'})
    expect(legend).toHaveTextContent('F₀ 10 Гц')
    expect(legend).toHaveTextContent('F₀ 20 Гц')
    expect(screen.getByRole('slider', {name: 'Маркер выбранных спектров'})).toHaveAttribute(
        'aria-keyshortcuts',
        expect.stringMatching(/\bF7\b/),
    )
    expect(unit).toHaveTextContent('Ускорение')
    expect(screen.getByRole('tab', {name: 'Просмотр спектров'})).toHaveFocus()
    return {user, unit, legend, step}
}

test('показывает информативные частоты и переключает гармоники сохранённых спектров', async () => {
    const {user, legend} = await openSavedSpectra()
    const informative = screen.getByRole('button', {name: 'Инф. частоты'})
    await user.click(informative)
    let details = within(await screen.findByRole('dialog', {name: /Информативные частоты/}))
    await waitFor(() => expect(details.getByLabelText('Опорные вкладыши')).toHaveValue('90'))
    const bearing = details.getByRole('combobox', {name: 'Подшипник'})
    expect(bearing).toHaveTextContent('ОП9')
    expect(details.getByLabelText('Наружная обойма')).toHaveValue('')
    expect(details.getByLabelText('Zмуф × F₀')).toHaveValue('')
    expect(details.getByRole('group', {name: 'Лопатки'})).toBeVisible()
    expect(details.getByRole('group', {name: 'Валы'})).toBeVisible()
    expect(details.getByRole('group', {name: 'Зубчатые зацепления'})).toBeVisible()
    await user.click(bearing)
    await user.click(await screen.findByRole('option', {name: 'УП3'}))
    expect(details.getByLabelText('Опорные вкладыши')).toHaveValue('')
    expect(details.getByLabelText('Упорные вкладыши')).toHaveValue('30')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(informative).toHaveFocus())
    const overviewMarker = screen.getByRole('slider', {name: 'Маркер выбранных спектров'})
    overviewMarker.focus()
    await user.keyboard('{F5}')
    details = within(await screen.findByRole('dialog', {name: /Информативные частоты/}))
    expect(details.getByLabelText('Опора', {exact: true})).toHaveValue('1')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(overviewMarker).toHaveFocus())
    const curves = within(legend).getAllByRole('button')
    await user.click(curves[1]!)
    await user.click(informative)
    details = within(await screen.findByRole('dialog', {name: /Информативные частоты/}))
    expect(details.getByLabelText('8,0', {exact: true})).toHaveValue('160')
    expect(details.getByLabelText('Опорные вкладыши')).toHaveValue('')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(informative).toHaveFocus())
    await user.click(curves[0]!)
    const harmonics = screen.getByRole('combobox', {name: 'Гармоники'})
    expect(harmonics).toHaveTextContent('Не показывать')
    await user.keyboard('{F2}')
    expect(harmonics).toHaveTextContent('Маркера')
    await user.keyboard('{F2}')
    expect(harmonics).toHaveTextContent('F₀')
    await user.keyboard('{F2}')
    expect(harmonics).toHaveTextContent('Подшипник')
    await user.keyboard('{Alt>}y{/Alt}')
    expect(harmonics).toHaveTextContent('Не показывать')
    await user.keyboard('{Alt>}j{/Alt}')
    expect(harmonics).toHaveTextContent('F₀')
    await user.keyboard('{Alt>}v{/Alt}')
    expect(harmonics).toHaveTextContent('Маркера')
})

test('пересчитывает размерность и относительные частоты сохранённых спектров', async () => {
    const {user, unit, step} = await openSavedSpectra()
    await user.keyboard('{F3}')
    expect(unit).toHaveTextContent('Скорость')
    await user.keyboard('{F3}{F3}')
    expect(unit).toHaveTextContent('Ускорение')
    const cursor = screen.getByRole('slider', {name: 'Маркер спектра'})
    expect(cursor).toHaveAttribute('aria-keyshortcuts', expect.stringMatching(/\bF7\b/))
    cursor.focus()
    await user.keyboard('{ArrowRight}')
    const readout = screen.getByRole('status', {name: 'Левый маркер спектра'})
    expect(readout).toHaveTextContent('10')
    const rendered = () =>
        setChartOption.mock.calls
            .flatMap(
                ([option]) =>
                    (option as {series?: Array<{id?: string; data?: number[][]}>}).series ?? [],
            )
            .filter(({id, data}) => id === 'active-acoustic' && data)
            .at(-1)?.data
    unit.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('option', {name: 'В децибелах'})).not.toHaveAttribute(
        'data-disabled',
    )
    expect(screen.queryByRole('option', {name: 'Гц'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', {name: 'Скорость'}))
    await waitFor(() =>
        expect(screen.getByRole('combobox', {name: 'Размерность'})).toHaveTextContent('Скорость'),
    )
    expect(rendered()?.[1]?.[1]).toBeCloseTo(20)
    expect(readout).toHaveTextContent('20')
    expect(setOverviewOption).toHaveBeenLastCalledWith(
        expect.objectContaining({
            series: expect.arrayContaining([
                expect.objectContaining({data: [[0, step * 2, 0, 20]]}),
                expect.objectContaining({data: [[0, step * 2, 0, 20]]}),
            ]),
        }),
        expect.anything(),
    )
    screen.getByRole('slider', {name: 'Маркер спектра'}).focus()
    await user.keyboard('{F3}')
    expect(unit).toHaveTextContent('Перемещение')
    expect(rendered()?.[1]?.[1]).toBeCloseTo(40)
    expect(readout).toHaveTextContent('40')
    await user.keyboard('{F3}')
    expect(unit).toHaveTextContent('Ускорение')
    expect(rendered()?.[1]?.[1]).toBe(10)
    unit.focus()
    await user.keyboard('{F3}')
    expect(unit).toHaveTextContent('Скорость')
    expect(rendered()?.[1]?.[1]).toBeCloseTo(20)
    screen.getByRole('slider', {name: 'Маркер спектра'}).focus()
    await user.keyboard('{F7}')
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('F₀')
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('7,96')
    expect(setOverviewOption).toHaveBeenLastCalledWith(
        expect.objectContaining({
            xAxis: expect.objectContaining({name: 'Частота, F₀'}),
            series: expect.arrayContaining([
                expect.objectContaining({data: [[0, (step * 2) / 10, 0, 20]]}),
                expect.objectContaining({data: [[0, (step * 2) / 20, 0, 20]]}),
            ]),
        }),
        expect.anything(),
    )
    unit.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('option', {name: 'В децибелах'}))
    expect(unit).toHaveTextContent('В децибелах')
    const level = Math.fround(20 * Math.log10(20 / 1e-5))
    const floor = Math.fround(20 * Math.log10(4 / 1e-5))
    expect(rendered()?.[1]).toEqual([step / 10, level])
    const decibelsReadout = screen.getByRole('status', {name: 'Левый маркер спектра'})
    expect(decibelsReadout).toHaveTextContent('7,96')
    expect(decibelsReadout).toHaveTextContent('дБ')
    expect(setOverviewOption).toHaveBeenLastCalledWith(
        expect.objectContaining({
            xAxis: expect.objectContaining({name: 'Частота, F₀'}),
            yAxis: expect.objectContaining({
                name: 'Амплитуда, дБ',
                nameLocation: 'middle',
                nameRotate: 90,
            }),
            series: expect.arrayContaining([
                expect.objectContaining({data: [[0, (step * 2) / 10, floor, level]]}),
                expect.objectContaining({data: [[0, (step * 2) / 20, floor, level]]}),
            ]),
        }),
        expect.anything(),
    )
    unit.focus()
    await user.keyboard('{F3}')
    expect(rendered()?.[1]?.[1]).toBe(level)
    expect(unit).toHaveTextContent('В децибелах')
    await user.keyboard('{Enter}')
    expect(screen.getByRole('option', {name: 'Перемещение'})).toHaveAttribute('data-disabled')
    await user.click(await screen.findByRole('option', {name: 'Отключить дБ'}))
    expect(unit).toHaveTextContent('Скорость')
    expect(rendered()?.[1]).toEqual([step / 10, 20])
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('7,96')
    screen.getByRole('slider', {name: 'Маркер спектра'}).focus()
    await user.keyboard('{F3}')
    expect(unit).toHaveTextContent('Перемещение')
    expect(rendered()?.[1]?.[1]).toBeCloseTo(40)
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('F₀')
    unit.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('option', {name: 'Ускорение'}))
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('F₀')
    expect(rendered()?.[1]?.[1]).toBe(10)
    const upperMarker = screen.getByRole('slider', {name: 'Маркер спектра'})
    upperMarker.focus()
    await user.keyboard('{Control>}{F7}{/Control}')
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('F₀')
    unit.focus()
    await user.keyboard('{F7}')
    expect(unit).toHaveFocus()
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('Гц')
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('79,58')
})

test('отключает сечение для относительных частот и сбрасывает F₀ для спектра без оборотов', async () => {
    const {user, unit} = await openSavedSpectra()
    const sectionToggle = screen.getByRole('button', {name: 'Сечение'})
    expect(sectionToggle).toBeEnabled()
    unit.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('option', {name: 'Отн. F₀'}))
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('F₀')
    expect(sectionToggle).toBeDisabled()
    expect(screen.queryByRole('complementary', {name: 'Сечение спектров'})).toBeNull()
    unit.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('option', {name: 'Отключить F₀'}))
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('Гц')
    expect(sectionToggle).toBeEnabled()
    await user.keyboard('{F7}')
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('F₀')
    const selectionTab = screen.getByRole('tab', {name: 'Выбор спектра для просмотра'})
    fireEvent.pointerDown(selectionTab, {
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        clientX: 5000,
        clientY: 5000,
    })
    fireEvent.mouseDown(selectionTab, {button: 0, clientX: 5000, clientY: 5000})
    fireEvent.click(listRow('Измеренные данные', 2))
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const newCursor = await screen.findByRole('slider', {name: 'Маркер спектра'})
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('Гц')
    newCursor.focus()
    await user.keyboard('{F7}')
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('Гц')
    unit.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('option', {name: 'Отн. F₀'})).toHaveAttribute('data-disabled')
})

test.each([
    {status: 'ошибка', legendStatus: /Не удалось загрузить спектр/},
    {status: 'загрузка', legendStatus: /Загрузка…/},
])(
    'пересчитывает доступный спектр, когда у второго статус «$status»',
    async ({status, legendStatus}) => {
        let resolveSecondSeries!: () => void
        const secondSeries = new Promise<void>((resolve) => {
            resolveSecondSeries = resolve
        })
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
        vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
        const bytes = Buffer.alloc(8)
        bytes.writeFloatLE(10, 4)
        const payloadSha256 = createHash('sha256').update(bytes).digest('hex')
        const step = 1000 / (4 * Math.PI)
        request.mockImplementation(async ({method, data}, parse) => {
            const page = {
                ...data,
                uid: null,
                contractVersion: 1,
                hasMore: false,
                databaseWritePerformed: false,
            }
            if (method === apiMethods.getAcousticPeriods) {
                return parse({
                    ...page,
                    ownership: 'byUnitId',
                    periods: [
                        {
                            source: 'savedMeasurements',
                            ts: newer,
                            unitId: 'DV8',
                            objectIdKnown: false,
                            objectId: null,
                            acsTypes: [1],
                        },
                    ],
                })
            }
            if (method === apiMethods.getAcousticRecords) {
                return parse({
                    ...page,
                    objectIdKnown: false,
                    objectId: null,
                    records: [1, 2].map((id) => ({
                        ...record,
                        source: 'savedMeasurements',
                        unitId: 'DV8',
                        recordId: id,
                        pointNo: id,
                        sourcePointNo: id,
                        acsMode: 1,
                        units: 1,
                        scale: 0,
                        sampleCount: 2,
                        upperFreq: step,
                        payloadSha256,
                        filterFreq: null,
                    })),
                })
            }
            if (method === apiMethods.getAcousticSeries) {
                if (data.recordId === 2) {
                    if (status === 'ошибка') throw Error('Запись недоступна')
                    await secondSeries
                }
                return parse({
                    ...page,
                    recordKind: 'vector',
                    acsType: 1,
                    acsMode: 1,
                    count: 2,
                    totalSampleCount: 2,
                    encoding: 'float32le-base64',
                    payloadBase64: bytes.toString('base64'),
                    payloadSha256,
                    axis: {available: true, unit: 'Hz', origin: data.recordId === 2 ? 10 : 0, step},
                })
            }
            throw Error('Неожиданный запрос')
        })
        const {user} = setup(true)
        const measured = within(await screen.findByRole('list', {name: 'Измеренные данные'}))
        await measured.findAllByRole('checkbox')
        fireEvent.click(listRow('Измеренные данные', 0))
        fireEvent.click(listRow('Измеренные данные', 1), {shiftKey: true})
        await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
        await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
        const unit = screen.getByRole('combobox', {name: 'Размерность'})
        await waitFor(() => expect(unit).toBeEnabled())
        const legend = within(screen.getByRole('list', {name: 'Кривые выбранных спектров'}))
        expect(await legend.findByText(legendStatus)).toBeVisible()
        unit.focus()
        await user.keyboard('{Enter}')
        await user.click(await screen.findByRole('option', {name: 'Скорость'}))
        await waitFor(() => expect(unit).toHaveTextContent('Скорость'))
        const cursor = screen.getByRole('slider', {name: 'Маркер спектра'})
        cursor.focus()
        await user.keyboard('{ArrowRight}')
        expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('20')
        if (status === 'ошибка') return

        setOverviewOption.mockClear()
        resolveSecondSeries()
        await waitFor(() =>
            expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent(
                '10,00 м/с²',
            ),
        )
        unit.focus()
        await user.keyboard('{Enter}')
        expect(await screen.findByRole('option', {name: 'Скорость'})).toHaveAttribute(
            'data-disabled',
        )
        expect(screen.getByRole('option', {name: 'В децибелах'})).not.toHaveAttribute(
            'data-disabled',
        )
        const amplitudes = setOverviewOption.mock.calls
            .map(([option]) => (option as {series?: Array<{data?: number[][]}>}).series ?? [])
            .filter((series) => series.length === 2)
            .map((series) => series.map(({data}) => data?.[0]?.[3]))
        expect(amplitudes.length).toBeGreaterThan(0)
        expect(amplitudes.every((values) => values.every((value) => value === 10))).toBe(true)
    },
)

test('показывает скаляры со значением и уставками в сохранённых измерениях', async () => {
    request.mockImplementation(async ({method, data}, parse) => {
        const page = {
            ...data,
            uid: null,
            contractVersion: 1,
            hasMore: false,
            databaseWritePerformed: false,
        }
        const common = {
            source: 'savedMeasurements',
            unitId: 'DV8',
            objectIdKnown: false,
            objectId: null,
        }
        if (method === apiMethods.getAcousticPeriods)
            return parse({
                ...page,
                ownership: 'byUnitId',
                periods: [
                    {...common, ts: newer, acsTypes: [3]},
                    {...common, ts: older, acsTypes: [1, 2, 3]},
                ],
            })

        expect(method).toBe(apiMethods.getAcousticRecords)
        expect(
            data.acsType === 3 || ([1, 2].includes(Number(data.acsType)) && data.ts === older),
        ).toBe(true)
        const saved = {
            ...record,
            source: 'savedMeasurements',
            unitId: 'DV8',
            recordId: 325,
            pointNo: data.ts === newer ? 1 : 2,
            sourcePointNo: data.ts === newer ? 1 : 2,
            devType: 16,
            scale: null,
            upperFreq: 20000,
            payloadSha256: 'A'.repeat(64),
            filterFreq: null,
        }
        return parse({
            ...page,
            ...common,
            records:
                data.acsType !== 3
                    ? [
                          {
                              ...saved,
                              acsType: data.acsType,
                              recordId: 324 + Number(data.acsType),
                              sampleCount: 1600,
                          },
                      ]
                    : [
                          {
                              ...saved,
                              recordId: data.ts === newer ? 327 : 328,
                              recordKind: 'scalar',
                              acsType: 3,
                              acsMode: data.ts === newer ? 22 : 20,
                              units: data.ts === newer ? 11 : 13,
                              value: data.ts === newer ? 28.357 : 3.1828,
                              sampleCount: null,
                              lowerSetpoint: data.ts === newer ? 60 : 0,
                              upperSetpoint: data.ts === newer ? 80 : null,
                          },
                      ],
        })
    })
    const {user} = setup(true)
    const measured = within(screen.getByRole('list', {name: 'Измеренные данные'}))
    await user.dblClick(
        await measured.findByRole('button', {
            name: /ПАРАМЕТР.*Температура.*28\.36.*60\.00\/80\.00/,
        }),
    )
    const dialog = within(screen.getByRole('dialog', {name: 'Просмотр параметра'}))
    expect(dialog.getByLabelText('Тип')).toHaveValue('Температура (°C)')
    expect(dialog.getByLabelText('Нижняя')).toHaveValue('60.00')
    expect(dialog.getByLabelText('Верхняя')).toHaveValue('80.00')
    await user.click(dialog.getByText('Закрыть', {selector: 'button'}))
    expect(countRows('Выбранные акустические данные')).toBe(0)

    const dates = within(screen.getByRole('list', {name: 'Даты измерений'}))
    await user.click(dates.getByRole('checkbox', {name: /17\.11\./}))
    expect(
        await measured.findByRole('button', {name: /Состояние подшипника.*3\.18.*0\.00\/—/}),
    ).toBeVisible()
    expect(measured.getByRole('button', {name: /СПЕКТР/})).toBeVisible()
    expect(measured.getByRole('button', {name: /СИГНАЛ/})).toBeVisible()
    await user.click(screen.getByRole('checkbox', {name: 'Скалярные параметры'}))
    expect(measured.queryByRole('button', {name: /СПЕКТР/})).toBeNull()
    expect(measured.queryByRole('button', {name: /СИГНАЛ/})).toBeNull()

    const all = screen.getByRole('checkbox', {name: 'По всем опорам'})
    const newest = dates.getByRole('checkbox', {name: /18\.11\./})
    await user.click(all)
    await user.click(screen.getByRole('checkbox', {name: 'Опора 1'}))
    await user.click(all)
    await user.click(newest)
    expect(screen.queryByRole('checkbox', {name: 'Опора 1'})).not.toBeInTheDocument()
    await user.click(newest)
    await user.click(all)
    expect(screen.getByRole('checkbox', {name: 'Опора 1'})).toBeChecked()
    expect(measured.getByRole('button', {name: /Температура/})).toBeVisible()
    expect(measured.queryByRole('button', {name: /Состояние подшипника/})).toBeNull()
})

function countRows(name: string) {
    return within(screen.getByRole('list', {name})).queryAllByRole('listitem').length
}

test.each([
    {
        name: 'время из API в миллисекундах',
        axis: {available: true, unit: 's', origin: 0.001, step: 0.000390625},
        xName: 'Время, мс',
        coordinates: [1, 1.390625],
        marker: '3,73 мс',
        devType: 18,
    },
    {
        name: 'номер отсчёта без физической оси',
        axis: {available: false, reason: 'ACOUSTIC_SAVED_LEGACY_AXIS_NOT_PROVEN'},
        xName: 'Номер отсчёта',
        coordinates: [0, 1],
        marker: 'Номер отсчёта 7,00',
        devType: 16,
    },
])(
    'открывает дату только с сигналами MEAS27 и показывает $name',
    async ({axis, xName, coordinates, marker, devType}) => {
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(96)
        vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
        const bytes = Buffer.alloc(32)
        bytes.writeFloatLE(-1.25, 0)
        bytes.writeFloatLE(2.5, 28)
        const payloadSha256 = createHash('sha256').update(bytes).digest('hex')
        const selection = {source: 'savedMeasurements', unitId: 'DV8'}
        const period = {...selection, ts: newer, objectIdKnown: false, objectId: null}
        const response = {
            contractVersion: 1,
            uid: null,
            hasMore: false,
            databaseWritePerformed: false,
        }
        request.mockImplementation(async ({method, data}, parse) => {
            if (method === apiMethods.getAcousticPeriods) {
                return parse({
                    ...data,
                    ...response,
                    ownership: 'byUnitId',
                    periods: [{...period, acsTypes: [2], recordCount: 1}],
                })
            }
            if (method === apiMethods.getAcousticRecords) {
                return parse({
                    ...data,
                    ...response,
                    ...period,
                    records: [
                        {
                            ...record,
                            ...selection,
                            acsType: 2,
                            devType,
                            recordId: 354,
                            pointNo: 1,
                            sourcePointNo: 1,
                            upperFreq: 1000,
                            filterFreq: null,
                            sampleCount: 8,
                            payloadSha256,
                        },
                    ],
                })
            }
            expect(method).toBe(apiMethods.getAcousticSeries)
            expect(data).toEqual({
                ...selection,
                recordKind: 'vector',
                recordId: 354,
                offset: 0,
                count: 8,
            })
            return parse({
                ...data,
                ...response,
                acsType: 2,
                acsMode: 1,
                totalSampleCount: 8,
                encoding: 'float32le-base64',
                payloadBase64: bytes.toString('base64'),
                payloadSha256,
                axis,
            })
        })

        const {user} = setup(true)
        await user.click(screen.getByRole('checkbox', {name: 'Сигналы'}))
        const measured = within(screen.getByRole('list', {name: 'Измеренные данные'}))
        await user.click(await measured.findByRole('button', {name: /СИГНАЛ/}))
        await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
        await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
        const signal = await screen.findByRole('figure', {name: /График сигнала/})
        const caption = signal.querySelector('figcaption')
        expect(within(signal).getByText('Сигнал', {exact: true})).toBeVisible()
        expect(caption).toHaveTextContent('Опора 1 · Горизонтальное')
        expect(caption).not.toHaveTextContent('1000 Гц')
        expect(request).toHaveBeenCalledWith(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.getAcousticRecords,
                data: {...selection, ts: newer, acsType: 2, limit: 100, offset: 0},
            },
            expect.any(Function),
        )
        expect(setChartOption).toHaveBeenCalledWith(
            expect.objectContaining({
                xAxis: expect.objectContaining({name: xName}),
                dataZoom: [
                    expect.objectContaining({
                        type: 'inside',
                        xAxisIndex: 0,
                        zoomOnMouseWheel: false,
                    }),
                ],
                series: [
                    expect.objectContaining({
                        data: expect.arrayContaining([
                            [coordinates[0], -1.25],
                            [coordinates[1], 0],
                        ]),
                    }),
                ],
            }),
        )
        expect(screen.queryByRole('separator', {name: 'Размер графиков'})).not.toBeInTheDocument()
        screen.getByRole('slider', {name: 'Маркер сигнала'}).focus()
        const cursor = screen.getByRole('slider', {name: 'Маркер сигнала'})
        expect(screen.queryByRole('status', {name: 'Правый маркер сигнала'})).toBeNull()
        expect(cursor).toHaveAttribute('aria-keyshortcuts', expect.stringContaining('Enter'))
        await user.keyboard('{Enter}')
        expect(screen.getByRole('status', {name: 'Правый маркер сигнала'})).toBeVisible()
        await user.keyboard('{Escape}')
        expect(screen.queryByRole('status', {name: 'Правый маркер сигнала'})).toBeNull()
        const help = screen.getByRole('button', {name: 'Горячие клавиши графика'})
        await user.tab({shift: true})
        await user.tab({shift: true})
        expect(help).toHaveFocus()
        expect(await screen.findByRole('tooltip')).toHaveTextContent('Двойной щелчок / Enter')
        expect(screen.getByRole('tooltip')).not.toHaveTextContent('F6')
        await user.keyboard('{Escape}')
        cursor.focus()
        convertAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 54 ? 10 : -4))
        dispatchChartAction.mockClear()
        await user.keyboard('{ArrowUp}')
        expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: -2, max: 5}})
        expect(cursor).toHaveAttribute('aria-valuenow', '0')
        expect(dispatchChartAction).not.toHaveBeenCalled()
        await user.keyboard('{ArrowDown}')
        expect(setChartOption).toHaveBeenLastCalledWith({
            yAxis: {min: undefined, max: undefined},
        })
        fireEvent.click(cursor, {
            ctrlKey: true,
            button: 0,
            detail: 1,
            clientX: coordinates[0],
            clientY: 100,
        })
        expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: -2, max: 5}})
        await user.click(screen.getByRole('button', {name: 'Сбросить масштаб'}))
        expect(setChartOption).toHaveBeenLastCalledWith({
            yAxis: {min: undefined, max: undefined},
        })
        cursor.focus()
        setChartOption.mockClear()
        dispatchChartAction.mockClear()
        await user.keyboard('{ArrowRight}')
        expect(cursor).toHaveAttribute('aria-valuenow', '4')
        expect(setChartOption).not.toHaveBeenCalled()
        fireEvent.wheel(cursor, {deltaY: -120, clientX: coordinates[0]})
        expect(dispatchChartAction).toHaveBeenCalledWith(
            expect.objectContaining({type: 'dataZoom', startValue: coordinates[0]}),
        )
        const signalPosition = cursor.getAttribute('aria-valuenow')
        const step = coordinates[1]! - coordinates[0]!
        cursor.focus()
        await user.keyboard('{PageDown}')
        expect(dispatchChartAction).toHaveBeenLastCalledWith(
            expect.objectContaining({
                type: 'dataZoom',
                startValue: expect.closeTo(coordinates[0]! + 1.75 * step, 6),
                endValue: expect.closeTo(coordinates[0]! + 5.25 * step, 6),
            }),
        )
        expect(cursor).toHaveAttribute('aria-valuenow', signalPosition)
        await user.keyboard('{PageUp}')
        dispatchChartAction.mockClear()
        fireEvent.pointerDown(cursor, {pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1})
        fireEvent.pointerMove(cursor, {pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 40})
        fireEvent.pointerUp(cursor, {pointerId: 1, pointerType: 'mouse', clientX: 40})
        expect(dispatchChartAction).not.toHaveBeenCalled()
        await user.keyboard('{Home}{ArrowRight}')
        expect(cursor).toHaveAttribute('aria-valuenow', '2')
        fireEvent.wheel(cursor, {deltaY: -120, clientX: coordinates[0]})
        await user.keyboard('{Home}{ArrowRight}')
        expect(cursor).toHaveAttribute('aria-valuenow', '1')
        await user.click(screen.getByRole('button', {name: 'Сбросить масштаб'}))
        expect(cursor).toHaveFocus()
        await user.keyboard('{End}')
        expect(screen.getByRole('status', {name: 'Текущая точка сигнала'})).toHaveTextContent(
            marker,
        )
        const onZoom = onChartEvent.mock.calls.find(([event]) => event === 'datazoom')![1]
        const line = addChartGraphic.mock.calls[0]![0]
        containsChartPixel.mockReturnValue(false)
        act(onZoom)
        expect(line).toHaveProperty('ignore', true)

        await user.click(screen.getByRole('button', {name: 'Сбросить масштаб'}))
        expect(dispatchChartAction).toHaveBeenCalledWith(
            expect.objectContaining({type: 'dataZoom', start: 0, end: 100}),
        )
        containsChartPixel.mockReturnValue(true)
        act(onZoom)
        expect(line).toHaveProperty('ignore', false)
        expect(screen.getByRole('status', {name: 'Текущая точка сигнала'})).toHaveTextContent(
            marker,
        )
    },
)

beforeEach(() => {
    request.mockReset().mockImplementation(async ({method, data}, parse) => {
        const page = {...data, contractVersion: 1, hasMore: false}
        if (method === apiMethods.getAcousticPeriods) {
            return parse({
                ...page,
                periods: [newer, older].map((ts) => ({
                    source: 'archive',
                    ts,
                    objectIdKnown: false,
                    objectId: null,
                })),
            })
        }
        if (method === apiMethods.getAcousticRecords) {
            if (data.ts === older) throw Error('Архив временно недоступен')
            return parse({
                ...page,
                records: [1, 2, 3, 4].map((id) => ({
                    ...record,
                    recordId: id,
                    pointNo: id === 1 ? 2 : 1,
                    sourcePointNo: 7,
                    upperFreq: id * 1000,
                    ...(id === 4 ? {acsType: 2} : {}),
                })),
            })
        }
        throw Error('Неожиданный запрос')
    })
    getUnitList.mockResolvedValue(
        [8, 9].map((id) => ({
            id,
            name: 'Агрегат',
            deleted_at: null,
            blocks: [],
            shafts: [],
            transmissions: [],
            fulcrums: [
                {id: 'f1', number: 1},
                {id: 'f2', number: 2},
            ],
        })),
    )
})

test('собирает набор с нескольких агрегатов и массово исключает строки', async () => {
    const {user, switchAggregate} = setup()
    const measured = 'Измеренные данные'
    const chosen = 'Выбранные акустические данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 2), {shiftKey: true})
    expect(checkboxes(measured).map((element) => element.getAttribute('aria-checked'))).toEqual([
        'true',
        'true',
        'true',
        'false',
    ])
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    expect(countRows(chosen)).toBe(3)
    expect(checkboxes(chosen)).toHaveLength(0)
    expect(listRow(chosen, 0).textContent).toBe(listRow(measured, 0).textContent)
    expect(listRow(chosen, 0)).not.toHaveTextContent(/Насос|18\.11\.2026/)
    expect(screen.getByLabelText('Комментарий')).toHaveValue('Комментарий записи')

    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    expect(screen.getByRole('group', {name: 'Управление просмотром спектров'})).toBeVisible()
    fireEvent.keyDown(screen.getByRole('tab', {name: 'Выбор спектра для просмотра'}), {
        key: 'Enter',
    })
    expect(countRows(chosen)).toBe(3)

    switchAggregate()
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0), {ctrlKey: true})
    fireEvent.click(listRow(measured, 2), {ctrlKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    expect(countRows(chosen)).toBe(5)
    expect(
        within(screen.getByRole('list', {name: chosen})).getAllByRole('button', {
            name: /Вентилятор/,
        }),
    ).toHaveLength(2)
    await user.click(listRow(chosen, 0))
    fireEvent.click(listRow(chosen, 4), {ctrlKey: true})
    await user.click(screen.getByRole('button', {name: 'Убрать выбранные записи из просмотра'}))
    expect(countRows(chosen)).toBe(3)
    const chosenList = within(screen.getByRole('list', {name: chosen}))
    await user.click(chosenList.getAllByRole('button', {name: 'Убрать запись из просмотра'})[0]!)
    expect(countRows(chosen)).toBe(2)
})

test('тип меняет только верхний список, а отказ даты видно рядом с доступными записями', async () => {
    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    await user.click(checkboxes('Даты измерений')[1]!)
    expect(
        await screen.findByText('Не удалось загрузить измерения за некоторые даты'),
    ).toBeVisible()
    await user.click(screen.getByRole('checkbox', {name: 'Сигналы'}))
    expect(checkboxes(measured)).toHaveLength(1)
    expect(
        checkboxes('Даты измерений').every((item) => item.getAttribute('aria-checked') === 'true'),
    ).toBe(true)
    await user.click(screen.getByRole('checkbox', {name: 'По всем опорам'}))
    await user.click(screen.getByRole('checkbox', {name: 'Опора 2'}))
    expect(screen.getByText('Нет подходящих записей')).toBeVisible()
})

test('восстанавливает фильтр, даты и опоры при возвращении к выбору спектров', async () => {
    const {user, reopenSelection} = setup()
    const dateList = 'Даты измерений'
    await within(await screen.findByRole('list', {name: dateList})).findAllByRole('checkbox')
    await user.click(checkboxes(dateList)[1]!)
    await user.click(screen.getByRole('checkbox', {name: 'Сигналы'}))
    await user.click(screen.getByRole('checkbox', {name: 'По всем опорам'}))
    await user.click(await screen.findByRole('checkbox', {name: 'Опора 2'}))

    reopenSelection()

    expect(screen.getByRole('checkbox', {name: 'Сигналы'})).toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'По всем опорам'})).not.toBeChecked()
    expect(await screen.findByRole('checkbox', {name: 'Опора 2'})).toBeChecked()
    expect(checkboxes(dateList)[0]).toBeChecked()
    expect(checkboxes(dateList)[1]).toBeChecked()
    await user.click(screen.getByRole('button', {name: 'Снять фильтр'}))
    reopenSelection()
    expect(screen.getByRole('checkbox', {name: 'Сигналы'})).not.toBeChecked()
})

test('блокирует отдельные опоры в общем режиме и возвращает прежний выбор', async () => {
    const {user} = setup()
    const measured = 'Измеренные данные'
    const all = screen.getByRole('checkbox', {name: 'По всем опорам'})
    const first = await screen.findByRole('checkbox', {name: 'Опора 1'})
    const second = screen.getByRole('checkbox', {name: 'Опора 2'})
    await within(screen.getByRole('list', {name: measured})).findAllByRole('checkbox')
    expect(first).toBeDisabled()
    expect(second).toBeDisabled()
    expect(listRow('Опоры', 0)).toBeDisabled()

    await user.click(all)
    expect(second).toBeEnabled()
    await user.click(second)
    expect(checkboxes(measured)).toHaveLength(1)

    await user.click(all)
    expect(checkboxes(measured)).toHaveLength(4)
    await user.click(first)
    expect(all).toBeChecked()

    await user.click(all)
    expect(first).not.toBeChecked()
    expect(second).toBeChecked()
    expect(checkboxes(measured)).toHaveLength(1)
})

test('двойным щелчком добавляет только выбранный спектр и проверяет его совместимость', async () => {
    const {user} = setup()
    const measured = 'Измеренные данные'
    const chosen = 'Выбранные акустические данные'
    await within(screen.getByRole('list', {name: measured})).findAllByRole('checkbox')
    await user.dblClick(listRow(measured, 0))
    expect(countRows(chosen)).toBe(1)

    await user.click(checkboxes(measured)[2]!)
    await user.dblClick(listRow(measured, 1))
    expect(countRows(chosen)).toBe(2)
    expect(listRow(chosen, 1)).toHaveTextContent('2000 Гц')

    await user.dblClick(listRow(measured, 1))
    await user.dblClick(listRow(measured, 3))
    expect(countRows(chosen)).toBe(2)
    expect(screen.getByRole('tab', {name: 'Выбор спектра для просмотра'})).toHaveAttribute(
        'aria-selected',
        'true',
    )
})

test('не добавляет часть несовместимой группы и пропускает повторные записи', async () => {
    const {user} = setup()
    const measured = 'Измеренные данные'
    const chosen = 'Выбранные акустические данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 3), {shiftKey: true})
    const add = screen.getByRole('button', {name: 'Добавить выбранные записи'})
    expect(add).toBeDisabled()
    expect(countRows(chosen)).toBe(0)
    fireEvent.click(listRow(measured, 0))
    await user.click(add)
    await user.click(add)
    expect(countRows(chosen)).toBe(1)
})

test.each([
    ['двойным щелчком', 7.1, '7.10'],
    ['клавишей Enter', undefined, '—'],
] as const)(
    'открывает просмотр параметра %s и закрывает окно без записи',
    async (openWith, upperSetpoint, shownUpperSetpoint) => {
        const read = request.getMockImplementation()!
        request.mockImplementation(async (command, parse) => {
            if (command.method !== apiMethods.getAcousticRecords) return read(command, parse)
            return read(command, (response) => {
                const page = response as {records: unknown[]}
                return parse({
                    ...page,
                    records: [
                        ...page.records.slice(0, 1),
                        {
                            ...record,
                            recordId: 45,
                            pointNo: 1,
                            sourcePointNo: 1,
                            upperFreq: 0,
                            recordKind: 'scalar',
                            acsType: 3,
                            acsMode: 21,
                            value: 4.709,
                            filterFreq: 4.5,
                            upperSetpoint,
                        },
                    ],
                })
            })
        })
        const {user} = setup()
        const measured = 'Измеренные данные'
        const chosen = 'Выбранные акустические данные'
        await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
        const add = screen.getByRole('button', {name: 'Добавить выбранные записи'})
        fireEvent.click(listRow(measured, 0))
        fireEvent.click(listRow(measured, 1), {ctrlKey: true})
        expect(add).toBeDisabled()
        await user.click(listRow(measured, 0))
        await user.click(add)
        const parameterRow = listRow(measured, 1)
        await user.click(parameterRow)
        expect(add).toBeDisabled()
        if (openWith === 'двойным щелчком') {
            await user.dblClick(parameterRow)
        } else {
            await user.keyboard('{Enter}')
        }
        const dialog = within(screen.getByRole('dialog', {name: 'Просмотр параметра'}))
        expect(dialog.getByLabelText('Тип')).toHaveValue('Скорость (мм/с)')
        expect(dialog.getByLabelText('Значение')).toHaveValue('4.71')
        expect(dialog.getByLabelText('Нижняя')).toHaveValue('4.50')
        expect(dialog.getByLabelText('Верхняя')).toHaveValue(shownUpperSetpoint)
        for (const field of dialog.getAllByRole('textbox'))
            expect(field).toHaveAttribute('readonly')
        expect(dialog.queryByRole('button', {name: /^(ОК|Отмена)$/})).not.toBeInTheDocument()
        const apiCalls = request.mock.calls.length
        await user.click(dialog.getByText('Закрыть', {selector: 'button'}))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await waitFor(() => expect(parameterRow).toHaveFocus())
        expect(request.mock.calls).toHaveLength(apiCalls)
        expect(countRows(chosen)).toBe(1)
    },
)

test('различает записи двух архивных объектов с одинаковой датой в обоих списках', async () => {
    const read = request.getMockImplementation()!
    request.mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getAcousticPeriods) {
            return parse({
                ...command.data,
                contractVersion: 1,
                hasMore: false,
                periods: ['1', '2'].map((objectId) => ({
                    source: 'archive',
                    ts: newer,
                    objectIdKnown: true,
                    objectId,
                })),
            })
        }
        return read(command, (response) => {
            const page = response as {records: {recordId: number}[]}
            return parse({
                ...page,
                records: [{...page.records[0], recordId: Number(command.data.objectId)}],
            })
        })
    })
    const {user} = setup()
    await user.click(await screen.findByRole('checkbox', {name: /Объект 2/}))
    const measured = within(screen.getByRole('list', {name: 'Измеренные данные'}))
    await user.click(await measured.findByRole('checkbox', {name: /Объект 1/}))
    await user.click(await measured.findByRole('checkbox', {name: /Объект 2/}))
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    const chosen = within(screen.getByRole('list', {name: 'Выбранные акустические данные'}))
    expect(chosen.getByRole('button', {name: /Объект 1/})).toBeVisible()
    expect(chosen.getByRole('button', {name: /Объект 2/})).toBeVisible()
})

function mockNextSpectrum(
    amplitudes = [1.25, 2.5],
    recordId?: number,
    axis = {available: true, unit: 'Hz', origin: 2, step: 5},
) {
    const bytes = Buffer.alloc(amplitudes.length * 4)
    amplitudes.forEach((value, index) => bytes.writeFloatLE(value, index * 4))
    const respond: NonNullable<ReturnType<typeof request.getMockImplementation>> = async (
        {data},
        parse,
    ) =>
        parse({
            ...data,
            contractVersion: 1,
            acsType: 1,
            acsMode: 1,
            count: amplitudes.length,
            totalSampleCount: amplitudes.length,
            hasMore: false,
            encoding: 'float32le-base64',
            payloadBase64: bytes.toString('base64'),
            axis,
        })
    if (recordId === undefined) {
        request.mockImplementationOnce(respond)
    } else {
        const read = request.getMockImplementation()!
        request.mockImplementation((command, parse) => {
            if (
                command.method !== apiMethods.getAcousticSeries ||
                command.data.recordId !== recordId
            ) {
                return read(command, parse)
            }
            return respond(command, parse)
        })
    }
}

test('запрашивает расчётную F₀ при открытии анализа и хранит ручную частоту по записи', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    useSessionStore.getState().setSession({
        user: {id: 7, login: 'operator', name: 'Оператор'},
        token: 'test-token',
    })
    const peaks = [0, 1, 100, 1, 1, 1, 1, 1, 1, 0]
    mockNextSpectrum(peaks, 1, {available: true, unit: 'Hz', origin: 0, step: 100})
    mockNextSpectrum(peaks, 2, {available: true, unit: 'Hz', origin: 0, step: 200})
    const read = request.getMockImplementation()!
    request.mockImplementation(async (command, parse) => {
        const {method, data} = command
        if (method === apiMethods.getCapabilities)
            return parse({methods: {resolveAcousticSpinFrequency: true}})
        if (method !== apiMethods.resolveAcousticSpinFrequency) return read(command, parse)
        const first = data.recordId === 1
        return parse({
            ...data,
            contractVersion: 1,
            unitId: 'DV8',
            ts: newer,
            sourcePointNo: 7,
            status: first ? 'available' : 'unavailable',
            spinFrequencyHz: first ? 200 : null,
            basis: first ? 'spectrum-peak' : null,
            viaTransmission: false,
            reason: first ? null : 'NO_POSITIVE_SPIN_FREQUENCY',
            configurationSource: 'legacy-concrete',
            configurationSemanticSha256: 'A'.repeat(64),
            groupSha256: 'B'.repeat(64),
            vectorCount: 2,
            scalarCount: 0,
            databaseWritePerformed: false,
            diagnosisExecuted: false,
        })
    })

    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(screen.getByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 1), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))

    const toggle = screen.getByRole('button', {name: 'Анализ пиков'})
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(
        request.mock.calls.some(([{method}]) => method === apiMethods.resolveAcousticSpinFrequency),
    ).toBe(false)
    await user.click(toggle)
    const analysis = () =>
        within(screen.getByRole('complementary', {name: 'Анализ пиков в спектре'}))
    expect(await analysis().findByText('200,000 Гц')).toBeVisible()
    expect(await analysis().findByRole('table', {name: 'Пики спектра'})).toHaveTextContent('200,00')
    const upperMarker = screen.getByRole('slider', {name: 'Маркер спектра'})
    upperMarker.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(analysis().getByRole('row', {name: /левый маркер.*200,00/i})).toHaveAttribute(
        'data-state',
        'selected',
    )
    expect(request.mock.calls.map(([command]) => command)).toContainEqual(
        expect.objectContaining({
            method: apiMethods.resolveAcousticSpinFrequency,
            data: {
                source: 'archive',
                uid: 8,
                recordKind: 'vector',
                recordId: 1,
                pointNo: 2,
            },
        }),
    )

    await user.click(analysis().getByRole('button', {name: 'Изменить параметры'}))
    const dialog = within(screen.getByRole('dialog'))
    const input = dialog.getByLabelText('Оборотная частота F₀, Гц')
    await user.clear(input)
    await user.type(input, '100')
    await user.click(dialog.getByRole('button', {name: 'ОК'}))
    expect(analysis().getByText('100,000 Гц')).toBeVisible()

    const legend = within(screen.getByRole('complementary', {name: 'Легенда спектров'}))
    const first = legend.getByRole('button', {name: /1000 Гц/})
    const second = legend.getByRole('button', {name: /2000 Гц/})
    await user.click(second)
    expect(
        await analysis().findByText('Положительная оборотная частота не определена'),
    ).toBeVisible()
    expect(analysis().queryByText('100,000 Гц')).toBeNull()
    expect(await analysis().findByText('Неизвестный пик')).toBeVisible()
    await user.click(analysis().getByRole('button', {name: 'Изменить параметры'}))
    const unavailableDialog = within(screen.getByRole('dialog'))
    await user.type(unavailableDialog.getByLabelText('Оборотная частота F₀, Гц'), '400')
    await user.click(unavailableDialog.getByRole('button', {name: 'ОК'}))
    expect(analysis().getByText('400,000 Гц')).toBeVisible()
    expect(analysis().getByText('1*Fo')).toBeVisible()
    await user.click(first)
    expect(await analysis().findByText('100,000 Гц')).toBeVisible()
    await user.click(analysis().getByRole('button', {name: 'Восстановить оборотную частоту'}))
    expect(await analysis().findByText('200,000 Гц')).toBeVisible()
})

test('возвращает фокус кнопке легенды, когда графики недоступны', async () => {
    const read = request.getMockImplementation()!
    request.mockImplementation((command, parse) =>
        command.method === apiMethods.getAcousticSeries
            ? Promise.reject(new Error('Ряд недоступен'))
            : read(command, parse),
    )
    const {user} = setup()

    const measured = 'Измеренные данные'
    await within(screen.getByRole('list', {name: measured})).findAllByRole('checkbox')
    await user.click(listRow(measured, 0))
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))

    const legend = within(await screen.findByRole('complementary', {name: 'Легенда спектров'}))
    await legend.findByRole('button', {name: /Не удалось загрузить спектр/})
    expect(screen.queryAllByRole('slider')).toHaveLength(0)
    await user.click(legend.getByRole('button', {name: /закрыть/i}))
    expect(screen.getByRole('button', {name: 'Показать легенду'})).toHaveFocus()
})

test('накладывает доступные спектры по их шкалам и переключает верхний график из списка', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const read = request.getMockImplementation()!
    request.mockImplementation(async (command, parse) => {
        const {method, data} = command
        if (method !== apiMethods.getAcousticSeries) return read(command, parse)
        if (data.recordId === 3) throw Error('Запись временно недоступна')
        const bytes = Buffer.alloc(8)
        bytes.writeFloatLE(1.25, 0)
        bytes.writeFloatLE(2.5, 4)
        return parse({
            ...data,
            contractVersion: 1,
            acsType: 1,
            acsMode: 1,
            count: 2,
            totalSampleCount: 2,
            hasMore: false,
            encoding: 'float32le-base64',
            payloadBase64: bytes.toString('base64'),
            axis:
                data.recordId === 1
                    ? {available: true, unit: 'Hz', origin: 2, step: 5}
                    : {available: true, unit: 'Hz', origin: 20, step: 10},
        })
    })

    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(screen.getByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 2), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))

    const overview = within(await screen.findByRole('figure', {name: 'График выбранных спектров'}))
    const legendPanel = screen.getByRole('complementary', {name: 'Легенда спектров'})
    const legend = within(
        within(legendPanel).getByRole('list', {name: 'Кривые выбранных спектров'}),
    )
    const closeLegend = screen.getByRole('button', {name: 'Свернуть легенду'})
    expect(closeLegend).toHaveAttribute('aria-controls', legendPanel.id)
    expect(closeLegend).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() =>
        expect(setOverviewOption).toHaveBeenCalledWith(
            expect.objectContaining({
                series: expect.arrayContaining([
                    expect.objectContaining({
                        data: [[2, 7, 1.25, 2.5]],
                    }),
                    expect.objectContaining({
                        data: [[20, 30, 1.25, 2.5]],
                    }),
                ]),
            }),
            expect.anything(),
        ),
    )
    const unavailable = await legend.findByRole('button', {
        name: /3000 Гц.*Не удалось загрузить спектр/,
    })
    expect(unavailable).toBeVisible()
    const first = legend.getByRole('button', {name: /Насос.*18\.11\.2026.*02:.*гор\..*1000 Гц/})
    const second = legend.getByRole('button', {name: /Насос.*18\.11\.2026.*01:.*гор\..*2000 Гц/})
    expect(first).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('separator', {name: 'Размер графиков'})).toBeVisible()

    const sectionToggle = screen.getByRole('button', {name: 'Сечение'})
    expect(sectionToggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(sectionToggle)
    const section = screen.getByRole('complementary', {name: 'Сечение спектров'})
    expect(sectionToggle).toHaveAttribute('aria-controls', section.id)
    expect(sectionToggle).toHaveAttribute('aria-expanded', 'true')
    expect(legendPanel).toBeVisible()

    const lowerLeft = overview.getByRole('status', {name: 'Левый маркер выбранных спектров'})
    const lowerRight = overview.getByRole('status', {name: 'Правый маркер выбранных спектров'})
    const upperMarker = screen.getByRole('slider', {name: 'Маркер спектра'})
    upperMarker.focus()
    await user.keyboard('{Enter}')
    expect(lowerLeft).toHaveTextContent('2,00 Гц')
    expect(lowerRight).toHaveTextContent('Активный')
    dispatchChartAction.mockClear()
    act(() => onOverviewClick.mock.lastCall?.[1]({offsetX: 25.123456, offsetY: 100}))
    expect(lowerRight).toHaveTextContent('25,12 Гц')
    expect(section).toHaveTextContent('25,12 Гц')
    const sectionValues = within(section).getByRole('list', {name: 'Амплитуды сечения'})
    expect(
        within(sectionValues)
            .getAllByRole('listitem')
            .map((item) => item.textContent),
    ).toEqual([
        expect.stringMatching(/1000 Гц.* · 0,00$/),
        expect.stringMatching(/2000 Гц.* · 2,50$/),
    ])
    expect(first).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status', {name: 'Правый маркер спектра'})).toHaveTextContent(
        /25,12 Гц.*Вне диапазона/,
    )
    expect(addChartGraphic.mock.calls[2]?.[0]).toHaveProperty('ignore', true)
    expect(dispatchChartAction).not.toHaveBeenCalled()

    await user.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent(
        /2,00 Гц.*Вне диапазона/,
    )
    expect(screen.getByRole('status', {name: 'Правый маркер спектра'})).toHaveTextContent(
        /25,12 Гц.*Y 2,50.*отсчёт 30,00 Гц/,
    )
    expect(addChartGraphic.mock.calls.at(-4)?.[0]).toMatchObject({shape: {x1: 25.123456}})
    const lowerMarker = overview.getByRole('slider', {name: 'Маркер выбранных спектров'})
    lowerMarker.focus()
    await user.keyboard('{Home}{ArrowRight}{End}')
    expect(lowerMarker).toHaveAttribute('aria-valuetext', expect.stringContaining('30,00 Гц'))
    expect(section).toHaveTextContent(/30(?:,00)? Гц/)
    await user.keyboard('{Enter}')
    expect(lowerLeft).toHaveTextContent('Активный')
    expect(screen.getByRole('status', {name: 'Правый маркер спектра'})).toHaveTextContent(
        '30,00 Гц',
    )
    expect(dispatchChartAction).not.toHaveBeenCalled()
    expect(legend.getAllByRole('button')).toHaveLength(3)
    await user.click(closeLegend)
    const reopenLegend = screen.getByRole('button', {name: 'Показать легенду'})
    expect(reopenLegend).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('complementary', {name: 'Легенда спектров'})).toBeNull()
    expect(lowerRight).toHaveTextContent('30,00 Гц')
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('2,00 Гц')
    await user.click(reopenLegend)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(section).getByRole('button', {name: /закрыть/i}))
    expect(sectionToggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('complementary', {name: 'Сечение спектров'})).toBeNull()
    expect(
        request.mock.calls.filter(([command]) => command.method === apiMethods.getAcousticSeries),
    ).toHaveLength(3)
    await user.click(unavailable)
    lowerMarker.focus()
    await user.keyboard('{Home}{Enter}{ArrowRight}')
    expect(lowerRight).toHaveTextContent('Активный')
    setOverviewOption.mockClear()
    await user.click(
        within(screen.getByRole('group', {name: 'Управление просмотром спектров'})).getByRole(
            'button',
            {name: 'Сбросить масштаб'},
        ),
    )
    expect(setOverviewOption).toHaveBeenCalledWith({xAxis: {min: 'dataMin', max: 'dataMax'}})
    expect(lowerMarker).toHaveFocus()
    expect(lowerLeft).toHaveTextContent('Активный')
    await user.keyboard('{End}')
    expect(lowerLeft).toHaveTextContent('30,00 Гц')
})

test('переключает спектры стрелками в порядке легенды и сохраняет фокус и маркеры', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const read = request.getMockImplementation()!
    request.mockImplementation((command, parse) => {
        if (command.method !== apiMethods.getAcousticSeries) return read(command, parse)
        const bytes = Buffer.alloc(12)
        ;[1, 2, 3].forEach((value, index) => bytes.writeFloatLE(value, index * 4))
        return Promise.resolve(
            parse({
                ...command.data,
                contractVersion: 1,
                acsType: 1,
                acsMode: 1,
                count: 3,
                totalSampleCount: 3,
                hasMore: false,
                encoding: 'float32le-base64',
                payloadBase64: bytes.toString('base64'),
                axis: {available: true, unit: 'Hz', origin: 2, step: 5},
            }),
        )
    })
    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 2), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))

    const legend = within(await screen.findByRole('complementary', {name: 'Легенда спектров'}))
    const first = await legend.findByRole('button', {name: /1000 Гц/})
    const second = await legend.findByRole('button', {name: /2000 Гц/})
    const third = await legend.findByRole('button', {name: /3000 Гц/})
    await waitFor(() => expect(screen.getByRole('slider', {name: 'Маркер спектра'})).toBeVisible())
    await user.click(third)
    expect(third).toHaveAttribute('aria-pressed', 'true')

    let upper = screen.getByRole('slider', {name: 'Маркер спектра'})
    upper.focus()
    await user.keyboard('{ArrowRight}')
    convertAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 272 ? 0 : 10))
    convertOverviewAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 278 ? 0 : 20))
    await user.keyboard('{ArrowUp}')
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 5}})
    const before = screen.getByRole('status', {name: 'Левый маркер выбранных спектров'})
    expect(before).toHaveTextContent('7,00 Гц')
    await user.keyboard('{Control>}{ArrowUp}{/Control}')
    expect(second).toHaveAttribute('aria-pressed', 'true')
    upper = screen.getByRole('slider', {name: 'Маркер спектра'})
    expect(upper).toHaveFocus()
    expect(before).toHaveTextContent('7,00 Гц')
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 5}})
    await user.keyboard('{Control>}{ArrowUp}{/Control}')
    expect(first).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{Control>}{ArrowDown}{/Control}')
    expect(second).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{Control>}{ArrowDown}{/Control}')
    expect(third).toHaveAttribute('aria-pressed', 'true')

    const lower = screen.getByRole('slider', {name: 'Маркер выбранных спектров'})
    lower.focus()
    await user.keyboard('{Control>}{ArrowUp}{/Control}')
    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(lower).toHaveFocus()
    expect(before).toHaveTextContent('7,00 Гц')
})

test('пропускает недоступный спектр при переключении с нижнего графика', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const read = request.getMockImplementation()!
    request.mockImplementation((command, parse) => {
        if (command.method !== apiMethods.getAcousticSeries) return read(command, parse)
        if (command.data.recordId === 2) return Promise.reject(Error('Запись недоступна'))
        const bytes = Buffer.alloc(8)
        bytes.writeFloatLE(1, 0)
        bytes.writeFloatLE(2, 4)
        return Promise.resolve(
            parse({
                ...command.data,
                contractVersion: 1,
                acsType: 1,
                acsMode: 1,
                count: 2,
                totalSampleCount: 2,
                hasMore: false,
                encoding: 'float32le-base64',
                payloadBase64: bytes.toString('base64'),
                axis: {available: true, unit: 'Hz', origin: 2, step: 5},
            }),
        )
    })
    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 2), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))

    const legend = within(await screen.findByRole('complementary', {name: 'Легенда спектров'}))
    const first = await legend.findByRole('button', {name: /1000 Гц/})
    const second = await legend.findByRole('button', {name: /2000 Гц.*Не удалось загрузить/})
    const third = await legend.findByRole('button', {name: /3000 Гц/})
    const lower = await screen.findByRole('slider', {name: 'Маркер выбранных спектров'})
    await waitFor(() => expect(first).toHaveAttribute('aria-pressed', 'true'))
    lower.focus()
    await user.keyboard('{Control>}{ArrowDown}{/Control}')
    expect(third).toHaveAttribute('aria-pressed', 'true')
    expect(second).toHaveAttribute('aria-pressed', 'false')
    await user.keyboard('{Control>}{ArrowDown}{/Control}')
    expect(first).toHaveAttribute('aria-pressed', 'true')

    await user.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    lower.focus()
    await user.keyboard('{Control>}{ArrowUp}{/Control}')
    expect(first).toHaveAttribute('aria-pressed', 'true')

    await user.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    lower.focus()
    await user.keyboard('{Control>}{ArrowDown}{/Control}')
    expect(third).toHaveAttribute('aria-pressed', 'true')
    expect(lower).toHaveFocus()
})

test('применяет заливку к верхнему спектру без пересоздания графика', async () => {
    const {user} = await openSpectrumScaleComparison()
    const fill = screen.getByRole('combobox', {name: 'Заливка'})
    disposeChart.mockClear()
    dispatchChartAction.mockClear()

    fill.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('option', {name: 'Заливка цветом'}))

    expect(setChartOption).toHaveBeenCalledWith(
        expect.objectContaining({
            series: [
                expect.objectContaining({areaStyle: {color: '#1764b0', origin: 0, opacity: 1}}),
            ],
        }),
    )
    expect(disposeChart).not.toHaveBeenCalled()
    expect(dispatchChartAction).not.toHaveBeenCalled()
})

test('меняет геометрию нижнего графика и расстояние в каскаде', async () => {
    const {user, lower} = await openSpectrumScaleComparison()
    const view = screen.getByRole('combobox', {name: 'Вид'})
    const readGrid = () =>
        setOverviewOption.mock.calls
            .map(([option]) => (option as {grid?: {top: number; right: number}}).grid)
            .filter((grid) => grid !== undefined)
            .at(-1)!

    const initial = readGrid()
    view.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('option', {name: 'Поднятый'}))
    const raised = readGrid()
    expect(raised.top).toBeGreaterThan(initial.top)
    expect(raised.right).toBe(initial.right)

    view.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('option', {name: '3D'}))
    const cascade = readGrid()
    expect(cascade.right).toBeGreaterThan(initial.right)
    expect(cascade.top).toBe(raised.top)
    expect(setOverviewOption).toHaveBeenCalledWith(
        expect.objectContaining({
            xAxis: expect.objectContaining({splitLine: expect.objectContaining({show: false})}),
            yAxis: expect.objectContaining({splitLine: expect.objectContaining({show: false})}),
        }),
        {notMerge: true},
    )

    lower.focus()
    const frequency = lower.getAttribute('aria-valuenow')
    await user.keyboard('{Shift>}{ArrowUp}{/Shift}')
    expect(readGrid().top).toBeGreaterThan(cascade.top)
    expect(readGrid().right).toBeGreaterThan(cascade.right)
    expect(lower).toHaveAttribute('aria-valuenow', frequency)
})

async function openSpectrumScaleComparison() {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const read = request.getMockImplementation()!
    request.mockImplementation((command, parse) => {
        const {method, data} = command
        if (method !== apiMethods.getAcousticSeries) return read(command, parse)
        const first = data.recordId === 1
        const count = first ? 7 : 6
        const bytes = Buffer.alloc(count * 4)
        for (let index = 0; index < count; index++) {
            bytes.writeFloatLE(first ? index : index * 3, index * 4)
        }
        return Promise.resolve(
            parse({
                ...data,
                contractVersion: 1,
                acsType: 1,
                acsMode: 1,
                count,
                totalSampleCount: count,
                hasMore: false,
                encoding: 'float32le-base64',
                payloadBase64: bytes.toString('base64'),
                axis: {available: true, unit: 'Hz', origin: first ? 2 : 20, step: first ? 5 : 10},
            }),
        )
    })
    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(screen.getByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 1), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const upper = await screen.findByRole('slider', {name: 'Маркер спектра'})
    const lower = await screen.findByRole('slider', {name: 'Маркер выбранных спектров'})
    await waitFor(() =>
        expect(setOverviewOption).toHaveBeenCalledWith(
            expect.objectContaining({
                series: expect.arrayContaining([
                    expect.objectContaining({
                        data: expect.arrayContaining([[20, 70, 0, 15]]),
                    }),
                ]),
            }),
            expect.anything(),
        ),
    )
    return {user, upper, lower}
}

test('перемещает маркеры и гармоники на отдельном слое без перерисовки спектров', async () => {
    const {user, lower} = await openSpectrumScaleComparison()
    expect(setChartOption).toHaveBeenCalledWith(
        expect.objectContaining({
            series: expect.arrayContaining([
                expect.objectContaining({id: 'active-acoustic', silent: true}),
            ]),
        }),
    )
    expect(addChartGraphic).toHaveBeenCalled()
    expect(addOverviewGraphic).toHaveBeenCalled()
    const beforeHarmonics = addChartGraphic.mock.calls.length
    lower.focus()
    await user.keyboard('{F2}')
    expect(addChartGraphic.mock.calls.length).toBeGreaterThan(beforeHarmonics)
    setChartOption.mockClear()
    setOverviewOption.mockClear()
    const click = onOverviewClick.mock.calls.find(([event]) => event === 'click')![1]
    act(() => click({offsetX: 7, offsetY: 100}))
    expect(lower).toHaveAttribute('aria-valuenow', '7')
    await user.keyboard('{ArrowRight}')
    expect(lower).toHaveAttribute('aria-valuenow', '12')
    for (const [graphic] of [...addChartGraphic.mock.calls, ...addOverviewGraphic.mock.calls]) {
        expect(graphic).toMatchObject({silent: true, zlevel: 1})
    }
    expect(setChartOption).not.toHaveBeenCalled()
    expect(setOverviewOption).not.toHaveBeenCalled()
})

test('после сброса верхнего графика фокус остаётся на нём', async () => {
    const {user, upper} = await openSpectrumScaleComparison()
    await user.click(screen.getByRole('button', {name: 'Сбросить масштаб'}))
    expect(upper).toHaveFocus()
})

test('после выбора легенды и вида управление возвращается к последнему графику', async () => {
    const {user, lower} = await openSpectrumScaleComparison()
    lower.focus()
    const legend = within(screen.getByRole('complementary', {name: 'Легенда спектров'}))
    await user.click(legend.getByRole('button', {name: /2000 Гц/}))
    await waitFor(() => expect(lower).toHaveFocus())
    const before = lower.getAttribute('aria-valuenow')
    await user.keyboard('{ArrowRight}')
    expect(lower.getAttribute('aria-valuenow')).not.toBe(before)
    const view = screen.getByRole('combobox', {name: 'Вид'})
    await user.click(view)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(view).toHaveFocus())
    expect(view).toHaveTextContent('2D')
    await user.click(view)
    const option = await screen.findByRole('option', {name: '3D'})
    option.focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(lower).toHaveFocus())
})

test('сохраняет локальный масштаб верхнего графика при выборе спектра клавишей и легендой', async () => {
    const {user, upper} = await openSpectrumScaleComparison()
    const legend = within(screen.getByRole('complementary', {name: 'Легенда спектров'}))
    const first = legend.getByRole('button', {name: /1000 Гц/})
    const second = legend.getByRole('button', {name: /2000 Гц/})
    upper.focus()
    fireEvent.wheel(upper, {deltaY: -120, clientX: 17, clientY: 100})
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 9.5, endValue: 24.5}),
    )
    dispatchChartAction.mockClear()
    await user.keyboard('{Control>}{ArrowUp}{/Control}')
    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 20, endValue: 30}),
    )
    dispatchChartAction.mockClear()
    await user.click(first)
    expect(first).toHaveAttribute('aria-pressed', 'true')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 7, endValue: 27}),
    )
})

test('восстанавливает сеанс спектров после возврата из отбора', async () => {
    const {user} = await openSpectrumScaleComparison()
    convertAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 54 ? 10 : 0))
    convertOverviewAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 34 ? 20 : 0))
    const second = screen.getByRole('button', {name: /2000 Гц/})
    await user.click(second)
    const active = screen.getByRole('slider', {name: 'Маркер спектра'})
    active.focus()
    await user.keyboard('{End}{ArrowLeft}')
    fireEvent.wheel(active, {deltaY: -120, clientX: 45, clientY: 100})
    await user.keyboard('{ArrowUp}')
    expect(setOverviewOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 10}})
    const marker = active.getAttribute('aria-valuetext')
    expect(marker).toContain('60')

    const selectTab = screen.getByRole('tab', {name: 'Выбор спектра для просмотра'})
    fireEvent.keyDown(selectTab, {key: 'Enter'})
    expect(selectTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('slider', {name: 'Маркер спектра'})).not.toBeInTheDocument()
    expect(screen.getByRole('list', {name: 'Выбранные акустические данные'})).toBeVisible()
    fireEvent.keyDown(screen.getByRole('tab', {name: 'Просмотр спектров'}), {key: 'Enter'})

    const restored = await screen.findByRole('slider', {name: 'Маркер спектра'})
    expect(screen.getByRole('button', {name: /2000 Гц/})).toHaveAttribute('aria-pressed', 'true')
    expect(restored).toHaveAttribute('aria-valuetext', marker)
    expect(screen.getByRole('slider', {name: 'Маркер выбранных спектров'})).toHaveAttribute(
        'aria-valuenow',
        '60',
    )
    dispatchChartAction.mockClear()
    restored.focus()
    await user.keyboard('{PageDown}')
    expect(dispatchChartAction).toHaveBeenCalledWith(expect.objectContaining({type: 'dataZoom'}))
    setOverviewOption.mockClear()
    await user.keyboard('{ArrowDown}')
    expect(setOverviewOption).toHaveBeenCalledWith({
        yAxis: {min: undefined, max: undefined},
    })

    fireEvent.keyDown(selectTab, {key: 'Enter'})
    const chosen = within(screen.getByRole('list', {name: 'Выбранные акустические данные'}))
    const removeButtons = chosen.getAllByRole('button', {name: 'Убрать запись из просмотра'})
    await user.click(removeButtons[0]!)
    fireEvent.keyDown(screen.getByRole('tab', {name: 'Просмотр спектров'}), {key: 'Enter'})
    expect(screen.queryByRole('button', {name: /1000 Гц/})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: /2000 Гц/})).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('slider', {name: 'Маркер спектра'})).toHaveAttribute(
        'aria-valuetext',
        expect.stringContaining('Частота 60,00 Гц'),
    )
})

test('переключает фокус F6 и управляет легендой Alt+K с обоих графиков', async () => {
    const {user, upper, lower} = await openSpectrumScaleComparison()
    const closeLegend = screen.getByRole('button', {name: 'Свернуть легенду'})
    upper.focus()
    await user.keyboard('{F6}')
    expect(lower).toHaveFocus()
    await user.keyboard('{Shift>}{F6}{/Shift}')
    expect(upper).toHaveFocus()
    await user.keyboard('{Alt>}k{/Alt}')
    expect(screen.getByRole('button', {name: 'Показать легенду'})).toHaveAttribute(
        'aria-expanded',
        'false',
    )
    expect(upper).toHaveFocus()
    await user.keyboard('{F6}')
    expect(lower).toHaveFocus()
    await user.keyboard('{Alt>}k{/Alt}')
    expect(closeLegend).toHaveAttribute('aria-expanded', 'true')
    expect(lower).toHaveFocus()
})

test('нижний маркер перемещается с шагом активного спектра и десятикратным шагом с Ctrl', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const read = request.getMockImplementation()!
    request.mockImplementation((command, parse) => {
        if (command.method !== apiMethods.getAcousticSeries) return read(command, parse)
        const bytes = Buffer.alloc(101 * 4)
        for (let index = 0; index < 101; index++) bytes.writeFloatLE(index, index * 4)
        const first = command.data.recordId === 1
        return Promise.resolve(
            parse({
                ...command.data,
                contractVersion: 1,
                acsType: 1,
                acsMode: 1,
                count: 101,
                totalSampleCount: 101,
                hasMore: false,
                encoding: 'float32le-base64',
                payloadBase64: bytes.toString('base64'),
                axis: {available: true, unit: 'Hz', origin: first ? 2 : 20, step: first ? 5 : 10},
            }),
        )
    })
    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 1), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const lower = await screen.findByRole('slider', {name: 'Маркер выбранных спектров'})
    const legend = within(screen.getByRole('complementary', {name: 'Легенда спектров'}))
    const first = await legend.findByRole('button', {name: /1000 Гц/})
    const second = await legend.findByRole('button', {name: /2000 Гц/})
    await waitFor(() => expect(first).toHaveAttribute('aria-pressed', 'true'))
    lower.focus()
    await user.keyboard('{Control>}{ArrowRight}{/Control}')
    expect(lower).toHaveAttribute('aria-valuenow', '52')
    await user.click(second)
    lower.focus()
    await user.keyboard('{Control>}{ArrowRight}{/Control}')
    expect(lower).toHaveAttribute('aria-valuenow', '152')
    await user.keyboard('{Control>}{ArrowLeft}{/Control}')
    expect(lower).toHaveAttribute('aria-valuenow', '52')
    await user.keyboard('{ArrowRight}')
    expect(lower).toHaveAttribute('aria-valuenow', '62')

    await user.keyboard('{Enter}')
    const selectOverviewPoint = onOverviewClick.mock.calls.find(([event]) => event === 'click')![1]
    act(() => selectOverviewPoint({offsetX: 262, offsetY: 100}))
    await user.keyboard('{Enter}')
    expect(setOverviewOption).toHaveBeenLastCalledWith({xAxis: {min: 60, max: 270}})
    await user.keyboard('{ArrowRight}')
    expect(lower).toHaveAttribute('aria-valuenow', '72')
})

test('подтверждает частотный участок с обоих графиков по их сеткам и сохраняет обычное колесо локальным', async () => {
    const {user, upper, lower} = await openSpectrumScaleComparison()
    const selectOverviewPoint = onOverviewClick.mock.calls.find(([event]) => event === 'click')![1]
    lower.focus()
    await user.keyboard('{Enter}')
    act(() => selectOverviewPoint({offsetX: 25, offsetY: 100}))
    await user.keyboard('{Enter}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 2, endValue: 27}),
    )
    expect(setOverviewOption).toHaveBeenCalledWith({xAxis: {min: 2, max: 30}})

    upper.focus()
    await user.keyboard('{Escape}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', start: 0, end: 100}),
    )
    expect(setOverviewOption).toHaveBeenCalledWith({xAxis: {min: 'dataMin', max: 'dataMax'}})

    await user.keyboard('{Enter}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{Enter}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 2, endValue: 22}),
    )
    expect(setOverviewOption).toHaveBeenCalledWith({xAxis: {min: 2, max: 30}})
    lower.focus()
    await user.keyboard('{Escape}')
    expect(upper).toHaveAttribute('aria-valuetext', expect.stringContaining('Частота 2,00 Гц'))
    const optionsBeforeWheel = setOverviewOption.mock.calls.length
    fireEvent.wheel(upper, {deltaY: -120, clientX: 17, clientY: 100})
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 9.5, endValue: 24.5}),
    )
    expect(setOverviewOption).toHaveBeenCalledTimes(optionsBeforeWheel)
})

test('масштабирует собственную шкалу Y обоих графиков одним шагом и сбрасывает обе шкалы', async () => {
    const {user, upper, lower} = await openSpectrumScaleComparison()
    convertAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 54 ? 10 : 0))
    convertOverviewAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 34 ? 20 : 0))
    lower.focus()
    await user.keyboard('{ArrowUp}')
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 5}})
    expect(setOverviewOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 10}})

    upper.focus()
    await user.keyboard('{ArrowUp}')
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 2.5}})
    expect(setOverviewOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 5}})
    await user.click(screen.getByRole('button', {name: 'Сбросить масштаб'}))
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: undefined, max: undefined}})
    expect(setOverviewOption).toHaveBeenCalledWith({yAxis: {min: undefined, max: undefined}})
    expect(upper).toHaveAttribute('aria-valuetext', expect.stringContaining('Частота 2,00 Гц'))
})

test('прореживает спектр только для отрисовки и уменьшает шаг маркера при приближении', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    await user.dblClick(listRow(measured, 0))
    const amplitudes = Array.from({length: 1100}, (_, index) => index % 7)
    amplitudes[16] = 60
    amplitudes[17] = -99
    mockNextSpectrum(amplitudes, 1)
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const cursor = await screen.findByRole('slider', {name: 'Маркер спектра'})
    const renderedPoints = () =>
        setChartOption.mock.calls
            .flatMap(
                ([option]) =>
                    (option as {series?: Array<{id?: string; data?: Array<[number, number]>}>})
                        .series ?? [],
            )
            .filter(({id}) => id === 'active-acoustic')
            .map(({data}) => data)
            .filter((data) => data !== undefined)
            .at(-1)!
    expect(renderedPoints()).toHaveLength(550)
    expect(renderedPoints()).toContainEqual([87, -99])
    expect(renderedPoints()).not.toContainEqual([82, 60])
    expect(setChartOption).toHaveBeenCalledWith(
        expect.objectContaining({
            series: expect.arrayContaining([
                expect.objectContaining({
                    id: 'acoustic-amplitude-bounds',
                    showSymbol: false,
                    lineStyle: {opacity: 0},
                    data: [
                        [2, -99],
                        [2, 60],
                    ],
                }),
            ]),
        }),
    )

    cursor.focus()
    setOverviewOption.mockClear()
    await user.keyboard('{ArrowRight}')
    expect(cursor).toHaveAttribute('aria-valuenow', '2')
    expect(setOverviewOption).not.toHaveBeenCalled()

    fireEvent.wheel(cursor, {deltaY: -120, clientX: 2, clientY: 100})
    expect(renderedPoints()).toHaveLength(amplitudes.length)
    expect(renderedPoints()).toContainEqual([82, 60])
    await user.keyboard('{Home}{ArrowRight}')
    expect(cursor).toHaveAttribute('aria-valuenow', '1')
})

test('строит график по выделенной записи после снятия выделения с другой', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const {user, switchAggregate} = setup()
    const measured = 'Измеренные данные'
    const chosen = 'Выбранные акустические данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 2), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    fireEvent.click(listRow(chosen, 1))
    fireEvent.click(listRow(chosen, 2), {ctrlKey: true})
    fireEvent.click(listRow(chosen, 2), {ctrlKey: true})
    expect(
        request.mock.calls.some(([command]) => command.method === apiMethods.getAcousticSeries),
    ).toBe(false)

    mockNextSpectrum([1.25, 2.5], 2)
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    expect(await screen.findByRole('figure', {name: /График спектра/})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Сбросить масштаб'})).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticSeries,
            data: {
                uid: 8,
                source: 'archive',
                recordKind: 'vector',
                recordId: 2,
                offset: 0,
                count: 8192,
            },
        },
        expect.any(Function),
    )
    expect(setChartOption).toHaveBeenCalledWith(
        expect.objectContaining({
            xAxis: expect.objectContaining({name: 'Частота, Гц'}),
            yAxis: expect.objectContaining({
                name: 'мм/с',
                nameLocation: 'end',
                nameRotate: 0,
            }),
            series: [
                expect.objectContaining({
                    data: [
                        [2, 1.25],
                        [7, 2.5],
                    ],
                }),
            ],
        }),
    )
    const currentPoint = screen.getByRole('status', {name: 'Левый маркер спектра'})
    expect(currentPoint).toHaveTextContent('2,00 Гц')
    expect(currentPoint).toHaveTextContent('1,25 мм/с')
    screen.getByRole('slider', {name: 'Маркер спектра'}).focus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(currentPoint).toHaveTextContent('7,00 Гц')
    expect(currentPoint).toHaveTextContent('2,50 мм/с')
    expect(addChartGraphic.mock.calls[0]?.[0]).toMatchObject({shape: {x1: 7, x2: 7}})
    expect(addChartGraphic.mock.calls[1]?.[0]).toMatchObject({shape: {cx: 7, cy: 267.5}})
    expect(addChartGraphic.mock.calls[0]?.[0]).toMatchObject({
        style: {stroke: '#ff0000', lineWidth: 2},
    })
    expect(addChartGraphic.mock.calls[4]?.[0]).toMatchObject({
        style: {stroke: '#ff0000', lineWidth: 1},
        shape: {x1: 70, x2: 7, y1: 267.5, y2: 267.5},
    })
    expect(setChartOption).toHaveBeenCalledTimes(1)
    await user.keyboard('{ArrowLeft}')
    expect(currentPoint).toHaveTextContent('2,00 Гц')
    act(() => onChartClick.mock.lastCall?.[1]({offsetX: 6.8, offsetY: 100}))
    expect(currentPoint).toHaveTextContent('7,00 Гц')
    await user.keyboard('{Home}')
    expect(currentPoint).toHaveTextContent('2,00 Гц')
    await user.keyboard('{End}')
    expect(currentPoint).toHaveTextContent('7,00 Гц')
    fireEvent.keyDown(screen.getByRole('tab', {name: 'Выбор спектра для просмотра'}), {
        key: 'Enter',
    })
    expect(offChartClick).not.toHaveBeenCalled()
    const clickHandler = onChartClick.mock.lastCall?.[1]
    switchAggregate()
    expect(offChartClick).toHaveBeenCalledWith('click', clickHandler)
})

test('масштабирует спектр по частоте и перемещает видимый диапазон мышью', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(194)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const {user} = setup()
    const measured = within(await screen.findByRole('list', {name: 'Измеренные данные'}))
    await measured.findAllByRole('checkbox')
    await user.dblClick(listRow('Измеренные данные', 0))
    mockNextSpectrum([1, 2, 3, 4, 5, 6, 7, 8, 9])
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))

    const cursor = await screen.findByRole('slider', {name: 'Маркер спектра'})
    const overview = within(screen.getByRole('figure', {name: 'График выбранных спектров'}))
    const legend = within(screen.getByRole('list', {name: 'Кривые выбранных спектров'}))
    expect(legend.getAllByRole('button')).toHaveLength(1)
    expect(overview.getByRole('slider', {name: 'Маркер выбранных спектров'})).toBeVisible()
    const reset = screen.getByRole('button', {name: 'Сбросить масштаб'})
    const pointer = {pointerId: 1, pointerType: 'mouse', button: 0}
    const drag = (dx: number, dy = 0, button = 0) => {
        fireEvent.pointerDown(cursor, {...pointer, button, buttons: 1, clientX: 100, clientY: 100})
        fireEvent.pointerMove(cursor, {
            ...pointer,
            buttons: 1,
            clientX: 100 + dx,
            clientY: 100 + dy,
        })
        fireEvent.pointerUp(cursor, {...pointer, clientX: 100 + dx, clientY: 100 + dy})
        return fireEvent.click(cursor, {clientX: 100 + dx, clientY: 100 + dy, detail: 1})
    }

    drag(25)
    expect(dispatchChartAction).not.toHaveBeenCalled()
    fireEvent.wheel(cursor, {deltaY: -120, clientX: 22, clientY: 100})
    expect(setChartOption).toHaveBeenCalledWith(
        expect.objectContaining({
            dataZoom: [expect.objectContaining({xAxisIndex: 0, filterMode: 'none'})],
        }),
    )
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 12, endValue: 32}),
    )

    dispatchChartAction.mockClear()
    expect(drag(0, 20)).toBe(false)
    expect(drag(25, 0, 2)).toBe(true)
    expect(dispatchChartAction).not.toHaveBeenCalled()
    expect(drag(25)).toBe(false)
    expect(cursor).toHaveAttribute('aria-valuenow', '0')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 7, endValue: 27}),
    )

    fireEvent.pointerDown(cursor, {...pointer, buttons: 1, clientX: 100, clientY: 100})
    fireEvent.pointerUp(cursor, {...pointer, clientX: 100, clientY: 100})
    expect(fireEvent.click(cursor, {detail: 1})).toBe(true)
    act(() => onChartClick.mock.lastCall?.[1]({offsetX: 17, offsetY: 100}))
    expect(cursor).toHaveAttribute('aria-valuenow', '3')

    fireEvent.wheel(cursor, {deltaY: -120, clientX: 17, clientY: 100})
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 12, endValue: 22}),
    )
    drag(30)
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 9, endValue: 19}),
    )
    act(() => onChartClick.mock.lastCall?.[1]({offsetX: 9.2, offsetY: 100}))
    expect(cursor).toHaveAttribute('aria-valuenow', '2')

    drag(-500)
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 32, endValue: 42}),
    )
    cursor.focus()
    await user.keyboard('{End}')
    expect(cursor).toHaveAttribute('aria-valuenow', '8')
    await user.keyboard('{Home}')
    expect(cursor).toHaveAttribute('aria-valuenow', '6')

    await user.click(reset)
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', start: 0, end: 100}),
    )
    cursor.focus()
    await user.keyboard('{Home}')
    expect(cursor).toHaveAttribute('aria-valuenow', '0')

    const capturePointer = vi.fn<(id: number) => void>()
    Object.defineProperty(cursor, 'setPointerCapture', {value: capturePointer})
    fireEvent.wheel(cursor, {deltaY: -120, clientX: 22, clientY: 100})
    fireEvent.pointerDown(cursor, {...pointer, buttons: 1, clientX: 100, clientY: 100})
    expect(capturePointer).toHaveBeenCalledWith(1)
    fireEvent.pointerMove(cursor, {...pointer, buttons: 1, clientX: 110, clientY: 100})
    fireEvent.wheel(cursor, {deltaY: -120, clientX: 20, clientY: 100})
    fireEvent.pointerMove(cursor, {...pointer, buttons: 1, clientX: 120, clientY: 100})
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({
            type: 'dataZoom',
            startValue: expect.closeTo(14, 8),
            endValue: expect.closeTo(24, 8),
        }),
    )
    fireEvent.pointerUp(cursor, {...pointer, clientX: 120, clientY: 100})
    fireEvent.wheel(cursor, {deltaY: 120, clientX: 19, clientY: 100})
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({
            type: 'dataZoom',
            startValue: expect.closeTo(9, 8),
            endValue: expect.closeTo(29, 8),
        }),
    )
    drag(500)
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({
            type: 'dataZoom',
            startValue: 2,
            endValue: expect.closeTo(22, 8),
        }),
    )
})

test('показывает одноточечный спектр без изменения масштаба', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(194)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const {user} = setup()
    const measured = within(await screen.findByRole('list', {name: 'Измеренные данные'}))
    await measured.findAllByRole('checkbox')
    await user.dblClick(listRow('Измеренные данные', 0))
    mockNextSpectrum([1])
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))

    const cursor = await screen.findByRole('slider', {name: 'Маркер спектра'})
    expect(screen.queryByRole('button', {name: 'Сбросить масштаб'})).not.toBeInTheDocument()
    cursor.focus()
    await user.keyboard('{Enter}{Escape}')
    fireEvent.doubleClick(cursor, {button: 0, clientX: 2, clientY: 100})
    expect(cursor).toHaveAttribute('aria-valuetext', expect.stringContaining('Левый маркер'))
    expect(cursor).not.toHaveAttribute('aria-keyshortcuts', expect.stringContaining('Enter'))
    await user.keyboard('{ArrowUp}{ArrowDown}')
    expect(cursor.getAttribute('aria-keyshortcuts')?.split(' ')).not.toContain('ArrowUp')
    expect(setChartOption).toHaveBeenCalledTimes(1)
    fireEvent.wheel(cursor, {deltaY: -120, clientX: 100, clientY: 100})
    expect(dispatchChartAction).not.toHaveBeenCalled()
})

async function openSpectrumWithTwoMarkers() {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(194)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const {user, queryClient} = setup()
    const measured = within(await screen.findByRole('list', {name: 'Измеренные данные'}))
    await measured.findAllByRole('checkbox')
    await user.dblClick(listRow('Измеренные данные', 0))
    mockNextSpectrum([1, 2, 3, 4, 5, 6, 7, 8, 9])
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const cursor = await screen.findByRole('slider', {name: 'Маркер спектра'})
    async function refetchSpectrum(amplitudes: number[]) {
        mockNextSpectrum(amplitudes)
        const queryKey = queryKeys.home.acousticSeries(8, 'archive', 1)
        await act(async () => {
            await queryClient.invalidateQueries({queryKey})
            // React Query доставляет уведомление наблюдателю в следующей задаче.
            await new Promise((resolve) => setTimeout(resolve, 0))
        })
    }
    return {user, cursor, refetchSpectrum}
}

test('Page Up и Page Down сдвигают увеличенный спектр без изменения маркеров и масштаба Y', async () => {
    const {user, cursor} = await openSpectrumWithTwoMarkers()
    cursor.focus()
    dispatchChartAction.mockClear()
    expect(fireEvent.keyDown(cursor, {key: 'PageDown'})).toBe(true)
    expect(dispatchChartAction).not.toHaveBeenCalled()
    fireEvent.wheel(cursor, {deltaY: -120, clientX: 22, clientY: 100})
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 12, endValue: 32}),
    )
    const marker = cursor.getAttribute('aria-valuenow')
    setChartOption.mockClear()
    expect(fireEvent.keyDown(cursor, {key: 'PageDown', ctrlKey: true})).toBe(true)
    expect(fireEvent.keyDown(cursor, {key: 'PageDown'})).toBe(false)
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 22, endValue: 42}),
    )
    expect(cursor).toHaveAttribute('aria-valuenow', marker)
    expect(setChartOption.mock.calls.some(([option]) => 'yAxis' in (option as object))).toBe(false)
    dispatchChartAction.mockClear()
    expect(fireEvent.keyDown(cursor, {key: 'PageDown'})).toBe(false)
    expect(dispatchChartAction).not.toHaveBeenCalled()
    await user.keyboard('{PageUp}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 12, endValue: 32}),
    )
    await user.keyboard('{PageUp}{PageUp}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 2, endValue: 22}),
    )
})

test('после фиксации границ стрелки сдвигают зону и обновляют СКЗ и среднее', async () => {
    const {user, cursor} = await openSpectrumWithTwoMarkers()
    const readings = screen.getByLabelText('Показатели спектра')
    const left = screen.getByLabelText('Левый маркер спектра')
    const right = screen.getByLabelText('Правый маркер спектра')
    expect(readings).toHaveTextContent(/Среднее\s*5$/)
    cursor.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}{ArrowRight}{ArrowRight}{Enter}')
    expect(readings).toHaveTextContent(/СКЗ\s*4,172\s*Среднее\s*3,5/)
    await user.keyboard('{End}{ArrowRight}')
    expect(left).toHaveTextContent('17,00 Гц')
    expect(right).toHaveTextContent('27,00 Гц')
    expect(readings).toHaveTextContent(/СКЗ\s*5,3428\s*Среднее\s*4,5/)
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 17, endValue: 27}),
    )
    await user.keyboard('{Control>}{ArrowLeft}{/Control}')
    expect(left).toHaveTextContent('17,00 Гц')
    expect(right).toHaveTextContent('27,00 Гц')
    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}')
    expect(left).toHaveTextContent('2,00 Гц')
    expect(right).toHaveTextContent('12,00 Гц')
    await user.keyboard('{Escape}{ArrowRight}')
    expect(left).toHaveTextContent('7,00 Гц')
    expect(readings).toHaveTextContent(/Среднее\s*5$/)
})

test('Page Down сдвигает участок, подтверждённый двумя маркерами', async () => {
    const {user, cursor} = await openSpectrumWithTwoMarkers()
    cursor.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}{ArrowRight}{ArrowRight}{Enter}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 12, endValue: 22}),
    )
    await user.keyboard('{PageDown}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 17, endValue: 27}),
    )
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('12,00 Гц')
    expect(screen.getByRole('status', {name: 'Правый маркер спектра'})).toHaveTextContent(
        '22,00 Гц',
    )
})

test('изменяет видимые границы Y с клавиатуры, сохраняя частоту и показания маркера', async () => {
    const {user, cursor, refetchSpectrum} = await openSpectrumWithTwoMarkers()
    const right = screen.getByRole('status', {name: 'Правый маркер спектра'})
    const left = screen.getByRole('status', {name: 'Левый маркер спектра'})
    const leftLine = addChartGraphic.mock.calls[0]![0]
    const leftPoint = addChartGraphic.mock.calls[1]![0]
    convertAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 54 ? 10 : 0))

    expect(cursor).toHaveAttribute(
        'aria-keyshortcuts',
        expect.stringContaining('ArrowUp ArrowDown'),
    )
    await user.keyboard('{ArrowUp}')
    fireEvent.keyDown(cursor, {key: 'ArrowUp'})
    expect(setChartOption).toHaveBeenCalledTimes(1)
    cursor.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}{ArrowRight}{ArrowRight}{Enter}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({startValue: 12, endValue: 22}),
    )
    dispatchChartAction.mockClear()
    convertAmplitudeToPixel.mockReturnValueOnce(40)
    await user.keyboard('{Control>}{ArrowUp}{/Control}{Shift>}{ArrowDown}{/Shift}')
    expect(setChartOption).toHaveBeenCalledTimes(1)
    await user.keyboard('{ArrowUp}')
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 5}})
    expect(disposeChart).not.toHaveBeenCalled()
    expect(dispatchChartAction).not.toHaveBeenCalled()
    expect(cursor).toHaveAttribute('aria-valuenow', '2')
    expect(left).toHaveTextContent(/X 12,00 Гц.*Y 3,00 мм\/с/)
    expect(right).toHaveTextContent(/X 22,00 Гц.*Y 5,00 мм\/с/)
    expect(leftLine).toHaveProperty('ignore', false)
    expect(leftPoint).toHaveProperty('ignore', true)

    await user.keyboard('{ArrowUp}')
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 2.5}})
    await user.keyboard('{Escape}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({start: 0, end: 100}),
    )
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: 0, max: 2.5}})
    await refetchSpectrum([11, 12, 13, 14, 15, 16, 17, 18, 19])
    await waitFor(() => expect(left).toHaveTextContent(/X 12,00 Гц.*Y 13,00 мм\/с/))
    expect(setChartOption).toHaveBeenLastCalledWith(
        expect.objectContaining({yAxis: expect.objectContaining({min: 0, max: 2.5})}),
    )
    await user.click(screen.getByRole('button', {name: 'Сбросить масштаб'}))
    expect(setChartOption).toHaveBeenLastCalledWith({
        yAxis: {min: undefined, max: undefined},
    })
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({start: 0, end: 100}),
    )
})

test('масштабирует Y спектра щелчками с Ctrl внутри графика и отличает их от перетаскивания', async () => {
    const {cursor} = await openSpectrumWithTwoMarkers()
    convertAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 54 ? 10 : -4))
    const pointer = {pointerId: 1, pointerType: 'mouse', button: 0, ctrlKey: true, clientY: 100}
    const click = {ctrlKey: true, button: 0, detail: 1, clientX: 12, clientY: 100}
    const rightClick = {...click, button: 2}
    const auxClick = (options: MouseEventInit) =>
        fireEvent(cursor, new MouseEvent('auxclick', {bubbles: true, cancelable: true, ...options}))
    const capturePointer = vi.fn<(id: number) => void>()
    Object.defineProperty(cursor, 'setPointerCapture', {value: capturePointer})

    containsChartPixel.mockReturnValue(false)
    fireEvent.pointerDown(cursor, {...pointer, button: 2, buttons: 2, clientX: 12})
    expect(capturePointer).not.toHaveBeenCalled()
    expect(fireEvent.click(cursor, click)).toBe(true)
    expect(fireEvent.contextMenu(cursor, rightClick)).toBe(true)
    expect(auxClick(rightClick)).toBe(true)
    containsChartPixel.mockReturnValue(true)
    expect(fireEvent.contextMenu(cursor, {...rightClick, ctrlKey: false})).toBe(true)
    expect(auxClick({...rightClick, ctrlKey: false})).toBe(true)
    expect(auxClick({...rightClick, button: 1})).toBe(true)
    expect(setChartOption).toHaveBeenCalledTimes(1)

    fireEvent.wheel(cursor, {deltaY: -120, clientX: 12, clientY: 100})
    expect(dispatchChartAction).toHaveBeenCalledOnce()
    dispatchChartAction.mockClear()
    fireEvent.pointerDown(cursor, {...pointer, buttons: 1, clientX: 12})
    fireEvent.pointerMove(cursor, {...pointer, buttons: 1, clientX: 32})
    fireEvent.pointerUp(cursor, {...pointer, clientX: 32})
    expect(fireEvent.click(cursor, {...click, clientX: 32})).toBe(false)
    expect(setChartOption).toHaveBeenCalledTimes(1)

    fireEvent.pointerDown(cursor, {...pointer, buttons: 1, clientX: 12})
    fireEvent.pointerUp(cursor, {...pointer, clientX: 12})
    expect(fireEvent.click(cursor, click)).toBe(false)
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: -2, max: 5}})
    expect(cursor).toHaveFocus()
    expect(cursor).toHaveAttribute('aria-valuenow', '0')
    expect(fireEvent.contextMenu(cursor, rightClick)).toBe(false)
    expect(setChartOption).toHaveBeenCalledTimes(2)
    fireEvent.pointerDown(cursor, {...pointer, button: 2, buttons: 2, clientX: 12})
    fireEvent.pointerMove(cursor, {...pointer, button: -1, buttons: 2, clientX: 32})
    fireEvent.pointerUp(cursor, {...pointer, button: 2, clientX: 32})
    expect(auxClick({...rightClick, clientX: 32})).toBe(false)
    expect(setChartOption).toHaveBeenCalledTimes(2)
    expect(auxClick(rightClick)).toBe(false)
    expect(setChartOption).toHaveBeenLastCalledWith({
        yAxis: {min: undefined, max: undefined},
    })
    expect(auxClick(rightClick)).toBe(false)
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: -8, max: 20}})
    expect(dispatchChartAction).not.toHaveBeenCalled()
    expect(cursor).toHaveAttribute('aria-valuenow', '0')

    const modifiedPan = {...pointer, shiftKey: true}
    fireEvent.pointerDown(cursor, {...modifiedPan, buttons: 1, clientX: 12})
    fireEvent.pointerMove(cursor, {...modifiedPan, buttons: 1, clientX: 17})
    fireEvent.pointerUp(cursor, {...modifiedPan, clientX: 17})
    expect(dispatchChartAction).toHaveBeenCalledOnce()
    expect(setChartOption).toHaveBeenLastCalledWith({yAxis: {min: -8, max: 20}})
})

test('показывает оба маркера под спектром и выбирает диапазон с клавиатуры', async () => {
    const {user, cursor} = await openSpectrumWithTwoMarkers()
    const left = screen.getByRole('status', {name: 'Левый маркер спектра'})
    const right = screen.getByRole('status', {name: 'Правый маркер спектра'})
    expect(cursor.compareDocumentPosition(left) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(cursor.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(left).toHaveTextContent(/Активный.*X 2,00 Гц.*Y 1,00 мм\/с/)
    expect(right).toHaveTextContent(/X 2,00 Гц.*Y 1,00 мм\/с/)
    const leftLine = addChartGraphic.mock.calls[0]![0]
    const rightLine = addChartGraphic.mock.calls[2]![0]
    expect(rightLine).toHaveProperty('ignore', true)
    expect(cursor).toHaveAttribute('aria-keyshortcuts', expect.stringContaining('Enter Escape'))

    await user.keyboard('{Enter}')
    expect(cursor).toHaveAttribute('aria-valuetext', expect.stringContaining('Левый маркер'))
    cursor.focus()
    await user.keyboard('{End}{Enter}{Home}{ArrowRight}{ArrowRight}')
    expect(cursor).toHaveAttribute('aria-valuetext', expect.stringContaining('Левый маркер'))
    await user.keyboard('{Control>}{Enter}{/Control}')
    expect(cursor).toHaveAttribute('aria-valuetext', expect.stringContaining('Левый маркер'))
    await user.keyboard('{Enter}{ArrowRight}{Escape}')
    expect(left).toHaveTextContent('Активный')
    expect(right).toHaveTextContent(/X 17,00 Гц.*Y 4,00 мм\/с/)
    expect(dispatchChartAction).not.toHaveBeenCalled()
    await user.keyboard('{Enter}{Home}{ArrowLeft}{Enter}')
    expect(cursor).toHaveAttribute('aria-valuetext', expect.stringContaining('Правый маркер'))
    expect(cursor).toHaveAttribute('aria-valuenow', '2')
    expect(left).toHaveTextContent(/X 12,00 Гц.*Y 3,00 мм\/с/)
    expect(right).toHaveTextContent(/Активный.*X 12,00 Гц.*Y 3,00 мм\/с/)
    expect(leftLine).toMatchObject({ignore: false, shape: {x1: 12}})
    expect(rightLine).toMatchObject({ignore: false, shape: {x1: 12}})
    expect(dispatchChartAction).not.toHaveBeenCalled()

    await user.keyboard('{Control>}{ArrowRight}{/Control}{ArrowLeft}')
    fireEvent.keyDown(cursor, {key: 'Enter', repeat: true})
    expect(dispatchChartAction).not.toHaveBeenCalled()
    await user.keyboard('{Enter}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 12, endValue: 37}),
    )
    expect(cursor).toHaveAttribute('aria-valuetext', expect.stringContaining('Левый маркер'))
    expect(right).toHaveTextContent(/X 37,00 Гц.*Y 8,00 мм\/с/)
    expect(rightLine).toHaveProperty('ignore', false)
    await user.keyboard('{End}')
    expect(cursor).toHaveAttribute('aria-valuenow', '7')
    await user.keyboard('{Escape}{Home}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', start: 0, end: 100}),
    )
    expect(cursor).toHaveAttribute('aria-valuenow', '0')
})

test('выбирает границы двойным щелчком в области графика, игнорируя перетаскивание', async () => {
    const {user, cursor} = await openSpectrumWithTwoMarkers()
    const doubleClick = (x: number, options: MouseEventInit = {}) =>
        fireEvent.doubleClick(cursor, {button: 0, clientX: x, clientY: 100, ...options})
    const left = screen.getByRole('status', {name: 'Левый маркер спектра'})
    const right = screen.getByRole('status', {name: 'Правый маркер спектра'})
    containsChartPixel.mockReturnValue(false)
    doubleClick(12)
    containsChartPixel.mockReturnValue(true)
    doubleClick(12, {button: 2})
    doubleClick(12, {ctrlKey: true})
    expect(cursor).toHaveAttribute('aria-valuenow', '0')

    const pointer = {pointerId: 1, pointerType: 'mouse', button: 0, clientY: 100}
    fireEvent.pointerDown(cursor, {...pointer, buttons: 1, clientX: 12})
    fireEvent.pointerMove(cursor, {...pointer, buttons: 1, clientX: 37})
    fireEvent.pointerUp(cursor, {...pointer, clientX: 37})
    fireEvent.click(cursor, {clientX: 37, clientY: 100, detail: 1})
    fireEvent.pointerDown(cursor, {...pointer, buttons: 1, clientX: 37})
    fireEvent.pointerUp(cursor, {...pointer, clientX: 37})
    fireEvent.click(cursor, {clientX: 37, clientY: 100, detail: 2})
    doubleClick(37)
    expect(cursor).toHaveAttribute('aria-valuenow', '0')
    expect(left).toHaveTextContent('Активный')

    doubleClick(12)
    expect(cursor).toHaveFocus()
    expect(cursor).toHaveAttribute('aria-valuenow', '2')
    expect(right).toHaveTextContent('Активный')
    doubleClick(2)
    expect(cursor).toHaveAttribute('aria-valuenow', '2')
    expect(right).toHaveTextContent('Активный')
    expect(dispatchChartAction).not.toHaveBeenCalled()
    doubleClick(32)
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 12, endValue: 32}),
    )
    expect(left).toHaveTextContent('Активный')
    expect(right).toHaveTextContent(/X 32,00 Гц.*Y 7,00 мм\/с/)

    await user.keyboard('{Enter}{ArrowRight}')
    await user.click(screen.getByRole('button', {name: 'Сбросить масштаб'}))
    expect(left).toHaveTextContent('Активный')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', start: 0, end: 100}),
    )
})

test.each([false, true])(
    'сброс масштаба завершает выбор правого маркера (граница подтверждена: %s)',
    async (confirmed) => {
        const {user, cursor} = await openSpectrumWithTwoMarkers()
        const rightLine = addChartGraphic.mock.calls[2]![0]
        const left = screen.getByRole('status', {name: 'Левый маркер спектра'})
        cursor.focus()
        await user.keyboard('{ArrowRight}{ArrowRight}{Enter}{ArrowRight}{ArrowRight}')
        expect(rightLine).toHaveProperty('ignore', false)
        if (confirmed) await user.keyboard('{Enter}')
        await user.click(screen.getByRole('button', {name: 'Сбросить масштаб'}))
        expect(left).toHaveTextContent(/Активный.*X 12,00 Гц/)
        expect(rightLine).toHaveProperty('ignore', true)
        cursor.focus()
        await user.keyboard('{End}')
        expect(left).toHaveTextContent('42,00 Гц')
    },
)

test('сохраняет частоту фиксированного маркера при изменении видимого диапазона', async () => {
    const {user, cursor} = await openSpectrumWithTwoMarkers()
    const left = screen.getByRole('status', {name: 'Левый маркер спектра'})
    const right = screen.getByRole('status', {name: 'Правый маркер спектра'})
    const wheel = (frequency: number) =>
        fireEvent.wheel(cursor, {
            deltaY: -120,
            clientX: frequency,
            clientY: 100,
        })
    cursor.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}')
    wheel(22)
    wheel(32)
    const pointer = {pointerId: 1, pointerType: 'mouse', button: 0, clientY: 100}
    fireEvent.pointerDown(cursor, {...pointer, buttons: 1, clientX: 100})
    fireEvent.pointerMove(cursor, {...pointer, buttons: 1, clientX: 50})
    fireEvent.pointerUp(cursor, {...pointer, clientX: 50})
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 27, endValue: 37}),
    )
    const onZoom = onChartEvent.mock.calls.find(([event]) => event === 'datazoom')![1]
    act(onZoom)
    expect(left).toHaveTextContent(/X 12,00 Гц.*Вне диапазона/)
    expect(right).toHaveTextContent(/X 12,00 Гц.*Вне диапазона/)
    expect(addChartGraphic.mock.calls[0]?.[0]).toHaveProperty('ignore', true)
    expect(addChartGraphic.mock.calls[2]?.[0]).toHaveProperty('ignore', true)
    await user.keyboard('{End}{Enter}')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 12, endValue: 37}),
    )

    await user.keyboard('{Enter}{Escape}')
    expect(left).toHaveTextContent('Активный')
    expect(dispatchChartAction).toHaveBeenLastCalledWith(
        expect.objectContaining({type: 'dataZoom', start: 0, end: 100}),
    )
    expect(left).toHaveTextContent(/X 12,00 Гц.*Y 3,00 мм\/с/)
    wheel(17)
    wheel(17)
    wheel(17)
    await user.keyboard('{Home}{Enter}')
    expect(cursor).toHaveAttribute('aria-valuenow', '3')
    expect(right).toHaveTextContent('Активный')
})

test('при обновлении значений прежнего ряда сохраняет диапазон и выбор границы', async () => {
    const {user, cursor, refetchSpectrum} = await openSpectrumWithTwoMarkers()
    cursor.focus()
    await user.keyboard(
        '{ArrowRight}{ArrowRight}{Enter}{ArrowRight}{ArrowRight}{ArrowRight}{Enter}',
    )
    await user.keyboard('{Enter}')
    await refetchSpectrum([11, 12, 13, 14, 15, 16, 17, 18, 19])
    const right = screen.getByRole('status', {name: 'Правый маркер спектра'})
    await waitFor(() => expect(right).toHaveTextContent(/X 12,00 Гц.*Y 13,00 мм\/с/))
    expect(right).toHaveTextContent('Активный')
    expect(setChartOption).toHaveBeenLastCalledWith(
        expect.objectContaining({
            dataZoom: [expect.objectContaining({startValue: 12, endValue: 27})],
        }),
    )
    await user.keyboard('{End}')
    expect(cursor).toHaveAttribute('aria-valuenow', '5')
})

test('при замене частотной сетки сохраняет частоту и показывает выход за диапазон', async () => {
    const {user, cursor, refetchSpectrum} = await openSpectrumWithTwoMarkers()
    cursor.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}{Enter}{ArrowRight}')
    await refetchSpectrum([11])
    const replacement = await waitFor(() => {
        const slider = screen.getByRole('slider', {name: 'Маркер спектра'})
        expect(slider).toHaveAttribute('aria-valuemax', '0')
        return slider
    })
    expect(replacement).toHaveAttribute(
        'aria-valuetext',
        'Правый маркер. Частота 17,00 Гц. Вне диапазона',
    )
    expect(replacement).not.toHaveAttribute('aria-keyshortcuts', expect.stringContaining('Enter'))
})

test('сохраняет загруженный график при ошибке фонового обновления', async () => {
    const {queryClient, user} = setup()
    const measured = 'Измеренные данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    await user.click(listRow(measured, 1))
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    mockNextSpectrum()
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const graph = await screen.findByRole('figure', {name: /График спектра/})

    request.mockRejectedValueOnce(new Error('Архив временно недоступен'))
    const queryKey = queryKeys.home.acousticSeries(8, 'archive', 2)
    await act(async () => {
        await queryClient.invalidateQueries({queryKey})
        // React Query доставляет уведомление наблюдателю в следующей задаче.
        await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(queryClient.getQueryState(queryKey)?.status).toBe('error')
    await waitFor(() => expect(graph).toBeVisible())
})

test('обновляет список измерений, если выбранный спектр больше не существует', async () => {
    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    await user.click(listRow(measured, 1))
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    const readArchive = request.getMockImplementation()!
    request.mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getAcousticSeries) {
            throw Error('ACOUSTIC_RECORD_NOT_FOUND')
        }
        if (command.method === apiMethods.getAcousticRecords) {
            return parse({...command.data, contractVersion: 1, hasMore: false, records: []})
        }
        return readArchive(command, parse)
    })
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    await user.click(await screen.findByRole('button', {name: 'Обновить список'}))
    expect(screen.getByRole('tab', {name: 'Выбор спектра для просмотра'})).toHaveAttribute(
        'aria-selected',
        'true',
    )
    await waitFor(() => expect(checkboxes(measured)).toHaveLength(0))
    expect(
        request.mock.calls.filter(([command]) => command.method === apiMethods.getAcousticSeries),
    ).toHaveLength(1)
})

test('задаёт шаг из меню вида и использует его для графиков и клавиш', async () => {
    const {user, upper, lower} = await openSpectrumScaleComparison()
    const view = screen.getByRole('combobox', {name: 'Вид'})
    async function openStep() {
        await user.click(view)
        const option = await screen.findByRole('option', {name: 'Установить шаг…'})
        option.focus()
        await user.keyboard('{Enter}')
        return screen.findByRole('dialog', {name: 'Установка шага по оси Z'})
    }
    let dialog = await openStep()
    const field = within(dialog).getByLabelText('Шаг по оси Z, пикселей')
    expect(field).toHaveValue(12)
    await user.clear(field)
    await user.type(field, '3')
    await user.click(within(dialog).getByRole('button', {name: 'ОК'}))
    await waitFor(() => expect(upper).toHaveFocus())
    expect(view).toHaveTextContent('2D')
    await user.keyboard('{Shift>}{ArrowUp}{/Shift}')
    dialog = await openStep()
    expect(within(dialog).getByLabelText('Шаг по оси Z, пикселей')).toHaveValue(5)
    await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
    await user.click(view)
    const mode3d = await screen.findByRole('option', {name: '3D'})
    mode3d.focus()
    await user.keyboard('{Enter}')
    expect(view).toHaveTextContent('3D')
    const readGrid = () =>
        setOverviewOption.mock.calls
            .map(([option]) => (option as {grid?: {top: number; right: number}}).grid)
            .filter((grid) => grid !== undefined)
            .at(-1)!
    const before = readGrid()
    const position = lower.getAttribute('aria-valuenow')
    lower.focus()
    await user.keyboard('{Shift>}{ArrowUp}{/Shift}')
    expect(readGrid().top - before.top).toBe(2)
    expect(readGrid().right - before.right).toBe(2)
    expect(lower).toHaveAttribute('aria-valuenow', position)
    dialog = await openStep()
    expect(within(dialog).getByLabelText('Шаг по оси Z, пикселей')).toHaveValue(7)
})

test('разрешает настройку шага в 2D для единственного спектра', async () => {
    const {user} = setup()
    const measured = 'Измеренные данные'
    await within(await screen.findByRole('list', {name: measured})).findAllByRole('checkbox')
    fireEvent.click(listRow(measured, 0))
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const view = screen.getByRole('combobox', {name: 'Вид'})
    await user.click(view)
    const option = await screen.findByRole('option', {name: 'Установить шаг…'})
    expect(option).not.toHaveAttribute('aria-disabled', 'true')
    option.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog', {name: 'Установка шага по оси Z'})).toBeVisible()
})

async function setupArchiveSignals(withTachometers = false) {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
    const read = request.getMockImplementation()!
    request.mockImplementation(async (command, parse) => {
        const {method, data} = command
        if (method === apiMethods.getAcousticRecords) {
            return parse({
                ...data,
                contractVersion: 1,
                hasMore: false,
                records: [1, 2, 3, 4, 5].map((id) => ({
                    ...record,
                    acsType: 2,
                    recordId: id,
                    pointNo: id,
                    sourcePointNo: id,
                    direction: withTachometers && (id === 2 || id === 3) ? 16 : record.direction,
                    upperFreq: id * 1000,
                })),
            })
        }
        if (method !== apiMethods.getAcousticSeries) return read(command, parse)
        if (data.recordId === 4) throw Error('Запись временно недоступна')
        const id = Number(data.recordId)
        const samples = withTachometers && (id === 2 || id === 3) ? [5, 0, 5, 0] : [1, 2, 3]
        const bytes = Buffer.alloc(samples.length * 4)
        samples.forEach((value, index) => bytes.writeFloatLE(value, index * 4))
        const payloadSha256 = createHash('sha256').update(bytes).digest('hex')
        return parse({
            ...data,
            contractVersion: 1,
            acsType: 2,
            acsMode: 1,
            count: samples.length,
            totalSampleCount: samples.length,
            hasMore: false,
            encoding: 'float32le-base64',
            payloadBase64: bytes.toString('base64'),
            payloadSha256,
            axis:
                id === 5
                    ? {available: false, reason: 'нет временной оси'}
                    : {available: true, unit: 's', origin: (id - 1) / 1000, step: id / 1000},
        })
    })

    const {user} = setup()
    await user.click(screen.getByRole('checkbox', {name: 'Сигналы'}))
    const measured = 'Измеренные данные'
    await within(screen.getByRole('list', {name: measured})).findAllByRole('checkbox')
    return {user, measured}
}

test('показывает один сигнал из архива при первом переходе на просмотр спектров', async () => {
    const {user, measured} = await setupArchiveSignals()
    fireEvent.click(listRow(measured, 0))
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))

    const view = await screen.findByRole('group', {name: 'Просмотр сигнала'})
    expect(await within(view).findByRole('slider', {name: 'Маркер сигнала'})).toBeVisible()
    expect(within(view).getByLabelText('Показатели сигнала')).toHaveTextContent(/Цикл, мс\s*—/)
    // В jsdom нет расчёта высоты. Без растяжения контейнера панель в браузере схлопывается.
    expect(view).toHaveClass('grid', 'flex-1')
    expect(setChartOption).toHaveBeenCalledWith(
        expect.objectContaining({
            series: [
                expect.objectContaining({
                    data: [
                        [0, 1],
                        [1, 2],
                        [2, 3],
                    ],
                }),
            ],
        }),
    )
})

test('берёт тахосигнал того же измерения без добавления его на график и повторных запросов при сдвиге', async () => {
    const {user, measured} = await setupArchiveSignals(true)
    fireEvent.click(listRow(measured, 0))
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const graph = await screen.findByRole('slider', {name: 'Маркер сигнала'})
    const statistics = screen.getByLabelText('Показатели сигнала')
    await waitFor(() => expect(statistics).toHaveTextContent(/Цикл, мс\s*6,00/))
    expect(screen.getByLabelText('Текущая точка сигнала').parentElement).toBe(
        statistics.parentElement,
    )
    expect(screen.getAllByRole('slider')).toHaveLength(1)
    const calls = request.mock.calls.length
    graph.focus()
    await user.keyboard('{Enter}{ArrowRight}{Enter}{ArrowRight}')
    expect(request).toHaveBeenCalledTimes(calls)
})

test('показывает цикл по выбранному тахосигналу с наибольшей верхней частотой', async () => {
    const {user, measured} = await setupArchiveSignals(true)
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 2), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    await waitFor(() =>
        expect(screen.getByLabelText('Показатели сигнала')).toHaveTextContent(/Цикл, мс\s*6,00/),
    )
})

test('совместно показывает сигналы с разными временными сетками и переключает активную запись', async () => {
    const {user, measured} = await setupArchiveSignals()
    fireEvent.click(listRow(measured, 0))
    fireEvent.click(listRow(measured, 4), {shiftKey: true})
    await user.click(screen.getByRole('button', {name: 'Добавить выбранные записи'}))
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))

    const legendPanel = await screen.findByRole('complementary', {name: 'Легенда сигналов'})
    await user.click(within(legendPanel).getByRole('button', {name: /закрыть/i}))
    expect(legendPanel).not.toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Показать легенду'}))
    expect(legendPanel).toBeVisible()
    const legend = within(await screen.findByRole('list', {name: 'Кривые выбранных сигналов'}))
    const first = legend.getByRole('button', {name: /1000 Гц/})
    const second = legend.getByRole('button', {name: /2000 Гц/})
    expect(
        await legend.findByRole('button', {name: /4000 Гц.*Не удалось загрузить сигнал/}),
    ).toBeVisible()
    const samples = await legend.findByRole('button', {
        name: /5000 Гц.*Другая ось: номера отсчётов/,
    })
    expect(first).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() =>
        expect(setChartOption).toHaveBeenCalledWith(
            expect.objectContaining({
                xAxis: expect.objectContaining({min: 0, max: 8}),
                series: expect.arrayContaining([
                    expect.objectContaining({
                        data: [
                            [0, 1],
                            [1, 2],
                            [2, 3],
                        ],
                    }),
                    expect.objectContaining({
                        data: [
                            [1, 1],
                            [3, 2],
                            [5, 3],
                        ],
                    }),
                    expect.objectContaining({
                        data: [
                            [2, 1],
                            [5, 2],
                            [8, 3],
                        ],
                    }),
                ]),
            }),
        ),
    )
    const upper = screen.getByRole('slider', {name: 'Маркер сигнала'})
    const lower = screen.getByRole('slider', {name: 'Маркер выбранных сигналов'})
    const help = screen.getByRole('button', {name: 'Горячие клавиши графика'})
    const legendToggle = screen.getByRole('button', {name: 'Свернуть легенду'})
    expect(help.parentElement?.previousElementSibling).toBe(legendToggle)
    expect(help.closest('figure')).toBeNull()
    const toolbar = within(screen.getByRole('group', {name: 'Управление просмотром спектров'}))
    const reset = screen.getByRole('button', {name: 'Сбросить масштаб'})
    expect(toolbar.getByRole('button', {name: 'Сбросить масштаб'})).toBe(reset)
    expect(reset.closest('figure')).toBeNull()
    upper.focus()
    await user.keyboard('{F6}')
    expect(lower).toHaveFocus()
    await user.keyboard('{Shift>}{F6}{/Shift}')
    expect(upper).toHaveFocus()
    for (const cursor of [upper, lower]) {
        cursor.focus()
        await user.keyboard('{ArrowRight}')
        fireEvent.wheel(cursor, {deltaY: -120, clientX: 0, clientY: 100})
        dispatchChartAction.mockClear()
        await user.keyboard('{PageDown}')
        expect(dispatchChartAction).toHaveBeenCalledWith(
            expect.objectContaining({type: 'dataZoom'}),
        )
        dispatchChartAction.mockClear()
        await user.keyboard('{PageUp}')
        expect(dispatchChartAction).toHaveBeenCalledWith(
            expect.objectContaining({type: 'dataZoom'}),
        )
    }
    // Проверяем независимое вертикальное масштабирование обеих областей, не меняя X.
    convertAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 54 ? 10 : -4))
    convertSignalOverviewAmplitudeFromPixel.mockImplementation((pixel) => (pixel === 54 ? 20 : -8))
    for (const cursor of [upper, lower]) {
        cursor.focus()
        const markerPosition = cursor.getAttribute('aria-valuenow')
        dispatchChartAction.mockClear()
        setChartOption.mockClear()
        await user.keyboard('{ArrowUp}')
        expect(setChartOption).toHaveBeenCalledWith({yAxis: {min: -2, max: 5}})
        expect(setChartOption).toHaveBeenCalledWith({yAxis: {min: -4, max: 10}})
        expect(dispatchChartAction).not.toHaveBeenCalled()
        expect(cursor).toHaveAttribute('aria-valuenow', markerPosition)
        await user.keyboard('{ArrowDown}')
        expect(setChartOption).toHaveBeenLastCalledWith({
            yAxis: {min: undefined, max: undefined},
        })
        setChartOption.mockClear()
        fireEvent.click(cursor, {ctrlKey: true, button: 0, detail: 1, clientX: 1, clientY: 100})
        expect(setChartOption).toHaveBeenCalledWith({yAxis: {min: -2, max: 5}})
        expect(setChartOption).toHaveBeenCalledWith({yAxis: {min: -4, max: 10}})
        fireEvent(
            cursor,
            new MouseEvent('auxclick', {
                bubbles: true,
                cancelable: true,
                ctrlKey: true,
                button: 2,
                clientX: 1,
                clientY: 100,
            }),
        )
        expect(setChartOption).toHaveBeenLastCalledWith({
            yAxis: {min: undefined, max: undefined},
        })
        expect(dispatchChartAction).not.toHaveBeenCalled()
    }
    await user.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('slider', {name: 'Маркер сигнала'})).toHaveFocus()
    const activeSignal = screen.getByRole('slider', {name: 'Маркер сигнала'})
    await user.keyboard('{End}{ArrowUp}')
    const signalMarker = activeSignal.getAttribute('aria-valuetext')
    fireEvent.keyDown(screen.getByRole('tab', {name: 'Выбор спектра для просмотра'}), {
        key: 'Enter',
    })
    expect(screen.queryByRole('slider', {name: 'Маркер сигнала'})).not.toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('tab', {name: 'Просмотр спектров'}), {key: 'Enter'})
    expect(screen.getByRole('slider', {name: 'Маркер сигнала'})).toHaveAttribute(
        'aria-valuetext',
        signalMarker,
    )
    expect(second).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{ArrowDown}')
    await user.click(samples)
    expect(samples).toHaveAttribute('aria-pressed', 'true')
    expect(
        await legend.findByRole('button', {name: /1000 Гц.*Другая ось: время, мс/}),
    ).toBeVisible()
    await waitFor(() =>
        expect(setChartOption).toHaveBeenCalledWith(
            expect.objectContaining({
                xAxis: expect.objectContaining({name: 'Номер отсчёта'}),
                series: [
                    expect.objectContaining({
                        data: [
                            [0, 1],
                            [1, 2],
                            [2, 3],
                        ],
                    }),
                ],
            }),
        ),
    )
    const sampleCursor = screen.getByRole('slider', {name: 'Маркер сигнала'})
    sampleCursor.focus()
    await user.keyboard('{End}{ArrowUp}')
    const sampleMarker = sampleCursor.getAttribute('aria-valuetext')
    fireEvent.wheel(sampleCursor, {deltaY: -120, clientX: 0, clientY: 100})
    fireEvent.keyDown(screen.getByRole('tab', {name: 'Выбор спектра для просмотра'}), {
        key: 'Enter',
    })
    const chosen = within(screen.getByRole('list', {name: 'Выбранные акустические данные'}))
    for (const remove of chosen
        .getAllByRole('button', {name: 'Убрать запись из просмотра'})
        .slice(0, -1)) {
        fireEvent.click(remove)
    }
    fireEvent.keyDown(screen.getByRole('tab', {name: 'Просмотр спектров'}), {key: 'Enter'})
    const remaining = await screen.findByRole('slider', {name: 'Маркер сигнала'})
    expect(screen.queryByRole('separator', {name: 'Размер графиков'})).not.toBeInTheDocument()
    expect(remaining).toHaveAttribute('aria-valuetext', sampleMarker)
    dispatchChartAction.mockClear()
    setChartOption.mockClear()
    remaining.focus()
    await user.keyboard('{PageDown}{ArrowDown}')
    expect(dispatchChartAction).toHaveBeenCalledWith(
        expect.objectContaining({type: 'dataZoom', startValue: 0.5, endValue: 1.5}),
    )
    expect(setChartOption).toHaveBeenCalledWith({yAxis: {min: undefined, max: undefined}})
})

test('повторное F5 показывает сохранённые связи валов без повторной загрузки спектра', async () => {
    const bytes = Buffer.alloc(12)
    ;[0, 10, 4].forEach((value, index) => bytes.writeFloatLE(value, index * 4))
    const payloadSha256 = createHash('sha256').update(bytes).digest('hex')
    let savedTopology = false
    request.mockImplementation(async ({method, data}, parse) => {
        const page = {
            ...data,
            uid: null,
            contractVersion: 1,
            hasMore: false,
            databaseWritePerformed: false,
        }
        if (method === apiMethods.getAggregateFulcrums) {
            return parse({contractVersion: 1, uid: 8, fulcrums: [{number: 1, fulcrumId: 'f'}]})
        }
        if (method === apiMethods.getList) {
            return parse([
                {
                    id: 8,
                    bearings: [],
                    fulcrums: [{id: 'f', shaft: 's1'}],
                    shafts: savedTopology
                        ? [
                              {id: 's1', name: 'Вал 1'},
                              {id: 's2', name: 'Вал 2', drivingShaft: 's1', transmission: 't'},
                          ]
                        : [{id: 's1', name: 'Вал 1'}],
                    transmissions: savedTopology
                        ? [
                              {
                                  id: 't',
                                  type: 'gear',
                                  master: 's1',
                                  slave: 's2',
                                  transmissionRatio: 'by_teeth',
                                  drivingElement: '20',
                                  drivenElement: '40',
                              },
                          ]
                        : [],
                },
            ])
        }
        if (method === apiMethods.getAcousticPeriods) {
            return parse({
                ...page,
                ownership: 'byUnitId',
                periods: [
                    {
                        source: 'savedMeasurements',
                        ts: newer,
                        unitId: 'DV8',
                        objectIdKnown: false,
                        objectId: null,
                        acsTypes: [1],
                    },
                ],
            })
        }
        if (method === apiMethods.getAcousticRecords) {
            return parse({
                ...page,
                objectIdKnown: false,
                objectId: null,
                records: [
                    {
                        ...record,
                        source: 'savedMeasurements',
                        unitId: 'DV8',
                        recordId: 1,
                        pointNo: 1,
                        sourcePointNo: 1,
                        acsMode: 1,
                        units: 1,
                        scale: 0,
                        sampleCount: 3,
                        upperFreq: 100,
                        payloadSha256,
                        filterFreq: null,
                        rotationFrequencyHz: 10,
                    },
                ],
            })
        }
        if (method === apiMethods.getAcousticSeries) {
            return parse({
                ...page,
                recordKind: 'vector',
                acsType: 1,
                acsMode: 1,
                count: 3,
                totalSampleCount: 3,
                encoding: 'float32le-base64',
                payloadBase64: bytes.toString('base64'),
                payloadSha256,
                axis: {available: true, unit: 'Hz', origin: 0, step: 50},
            })
        }
        throw Error('Неожиданный запрос')
    })

    const {user, queryClient} = setup(true)
    await user.dblClick(
        await within(screen.getByRole('list', {name: 'Измеренные данные'})).findByRole('button', {
            name: /100 Гц/,
        }),
    )
    await user.click(screen.getByRole('tab', {name: 'Просмотр спектров'}))
    const cursor = await screen.findByRole('slider', {name: 'Маркер спектра'})
    cursor.focus()
    await user.keyboard('{F5}')
    let dialog = within(await screen.findByRole('dialog', {name: /Информативные частоты/}))
    expect(dialog.getByLabelText('F₀', {exact: true})).toHaveValue('10')
    expect(dialog.getByLabelText('Частота: Ведомые')).toHaveValue('')
    expect(dialog.getByLabelText('Частота: Ведущие шестерни')).toHaveValue('')
    await user.keyboard('{Escape}')
    const readCount = request.mock.calls.filter(
        ([command]) => command.method === apiMethods.getAcousticSeries,
    ).length
    expect(readCount).toBe(1)
    savedTopology = true
    await act(async () => {
        await queryClient.invalidateQueries({
            queryKey: queryKeys.home.bearingHarmonicsConfiguration(8),
        })
    })
    cursor.focus()
    await user.keyboard('{F5}')
    dialog = within(await screen.findByRole('dialog', {name: /Информативные частоты/}))
    await waitFor(() => expect(dialog.getByLabelText('Частота: Ведомые')).toHaveValue('5'))
    expect(dialog.getByLabelText('Частота: Ведущие шестерни')).toHaveValue('200')
    expect(
        within(dialog.getByRole('list', {name: 'Ведомые'})).getByRole('button', {name: 'Вал 2'}),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
        request.mock.calls.filter(([command]) => command.method === apiMethods.getAcousticSeries),
    ).toHaveLength(readCount)
})
